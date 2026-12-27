import { guestInventory } from './agentGuestProbe.ts'

// The selected physical instance, cron settings and state stay on the primary host.
// Only the requested VM's observations are returned to the API.
export function buildRuntimeProbe(name: string, manage: boolean) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/.test(name)) throw new Error('Invalid VM name.')
    return String.raw`
import datetime, json, re, subprocess, time
def read(*args):
    return subprocess.check_output(list(args), timeout=4, text=True, stderr=subprocess.DEVNULL).strip()
def epoch(value):
    if not value or value.startswith('0001-'): return 0
    return int(datetime.datetime.fromisoformat(value[:19]+'+00:00').timestamp())
name = ${JSON.stringify(name.toLowerCase())}
instances = json.loads(read('lxc','list','--format','json'))
def public_name(v):
    if re.fullmatch('warmv-[a-z0-9]{6}',v['name'],re.I) and v['config'].get('user.hanasand.nginx_pool'):
        return v['config'].get('user.hanasand.claimed_name','') if v['config']['user.hanasand.nginx_pool']=='assigned' else ''
    return v['name']
matches = [v for v in instances if public_name(v).lower() == name]
if len(matches) != 1: raise ValueError('Ambiguous VM')
vm = matches[0]
instance = vm['name']
if not re.fullmatch('[A-Za-z0-9][A-Za-z0-9._-]{0,62}', instance): raise ValueError('Invalid instance')
if vm['status'] == 'Stopped':
    print('stopped')
    exit()
if vm['status'] != 'Running': raise ValueError('Transitional state')
print('running')
try:
    env = read('docker','inspect','-f','{{if .State.Running}}{{range .Config.Env}}{{println .}}{{end}}{{end}}','internal_cron')
    settings = dict(line.split('=',1) for line in env.splitlines() if line.startswith('LXC_WATCHDOG_') and '=' in line)
    protected = instance in [n.strip() for n in settings['LXC_WATCHDOG_PROTECTED'].split(',')]
    if protected or vm['config'].get('user.hanasand.always_running') == 'true': print('protected')
    elif settings['LXC_WATCHDOG_DRY_RUN'] == 'true': print('dry-run')
    else:
        grace = int(settings['LXC_WATCHDOG_IDLE_SECONDS'])
        age = int(settings['LXC_WATCHDOG_MIN_AGE_SECONDS'])
        print('policy',grace,age)
        state = settings['LXC_WATCHDOG_STATE_DIR']+'/lxc_idle_watchdog_state.tsv'
        if not re.fullmatch('/home/(hanasand|ubuntu)/internal/data/cron/lxc_idle_watchdog_state[.]tsv',state): raise ValueError()
        now = int(time.time())
        if not 0 <= now-int(read('stat','-c','%Y',state)) <= 180: raise ValueError()
        # The watchdog writes a root-only file. Read the mounted copy inside
        # cron, selecting only the version and this instance's timestamp.
        rows = read('docker','exec','internal_cron','awk','-F',r'\t','-v','target='+instance,
                    'NR==1 {print; next} $1==target {print $2; exit}',
                    '/usr/src/app/data/cron/lxc_idle_watchdog_state.tsv').splitlines()
        if rows[0] != 'state-version-2': raise ValueError()
        since = int(rows[1]) if len(rows)>1 else 0
        created = epoch(vm.get('created_at'))
        last = max(created,epoch(vm.get('last_used_at')))
        if since < last or since > now: since = 0
        print('idle',grace,age,since,max(created+age,since+grace) if since else 0)
except Exception:
    pass
if vm['config'].get('user.hanasand.desktop')=='argon':
    uid=vm['config'].get('volatile.uuid','')
    if not re.fullmatch('[a-f0-9-]{36}',uid): raise ValueError('Missing instance identity')
    print('guest')
    try:
        with open('/run/hanasand-argon/'+uid) as file: report=json.load(file)
        if abs(time.time()-report['timestamp'])>120: raise ValueError('Stale agent')
        for key in report['run'][:256]:
            if re.fullmatch('[a-zA-Z0-9_.@-]{1,96}',key): print('unit',key)
        print('complete')
    except (ValueError, OSError, KeyError): print('partial')
    exit()
process = subprocess.Popen(['timeout','10','lxc','exec','--mode','non-interactive',instance,'--','sh','-s','--','${manage ? 'diagnostics' : 'inventory'}'],
    stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
with process:
    process.stdin.write(${JSON.stringify(guestInventory)}.encode())
    process.stdin.close()
    output = process.stdout.read(24001)
    process.stdout.close()
    code = process.wait(timeout=11)
print('guest')
print(output[:24000].decode(errors='replace'))
if code or len(output)>24000: print('partial')
else: print('complete')
`
}

const systemUnits = /^(?:systemd-.+|dbus|cron|crond|rsyslog|ssh|sshd|networkd-dispatcher|lxd-agent|snapd|polkit|irqbalance|unattended-upgrades|udisks2|ModemManager|NetworkManager|accounts-daemon|getty@.+|serial-getty@.+|containerd|docker|chrony|qemu-guest-agent|multipathd|tuned|avahi-daemon)$/
const validName = /^[A-Za-z0-9][A-Za-z0-9_.@-]{0,95}$/
const timestamp = (seconds: number) => seconds > 0 && seconds < 1e11 ? new Date(seconds * 1000).toISOString() : null

function idlePolicy(value: string) {
    if (/^policy \d+ \d+$/.test(value)) {
        const [, graceSeconds, minimumAgeSeconds] = value.split(' ').map(Number)
        return { state: 'conditional', graceSeconds, minimumAgeSeconds, idleSince: null, eligibleAtIfStillIdle: null }
    }
    if (value === 'protected' || value === 'dry-run') return { state: value }
    if (!/^idle \d{1,7} \d{1,7} \d{1,11} \d{1,11}$/.test(value)) return null
    const [graceSeconds, minimumAgeSeconds, since, deadline] = value.split(' ').slice(1).map(Number)
    return { state: 'conditional', graceSeconds, minimumAgeSeconds, idleSince: timestamp(since), eligibleAtIfStillIdle: timestamp(deadline) }
}

export function parseRuntimeProbe(output: string, manage: boolean) {
    if (output === 'stopped') return { runtimeStatus: 'stopped', services: [], diagnostics: null, idlePolicy: null }
    const [header, guest] = output.split('\nguest\n', 2)
    if (header.split('\n')[0] !== 'running' || !guest) throw new Error('Missing workload results.')
    const services = new Map<string, { name: string; source: string; port?: number }>()
    const diagnostics = new Map<string, { name: string; errors5xx?: number; badGateway?: number; badGatewayMentioningPwned?: number; newCommits?: number; topics: string[] }>()
    let partial = guest.split('\n').at(-1) !== 'complete'
    for (const line of guest.split('\n')) {
        if (line === 'partial') partial = true
        const [source, key, detail, bad, related] = line.split(' ')
        if (!validName.test(key || '')) {
            if (['docker', 'socket', 'unit'].includes(source)) partial = true
            continue
        }
        if (source === 'socket') {
            if (!/^\d{1,5}$/.test(key) || +key <= 0 || +key > 65535 || !validName.test(detail || '')) { partial = true; continue }
            if (!systemUnits.test(detail) && !['systemd-resolve', 'systemd-network', 'docker-proxy'].includes(detail)) services.set(source + key + ':' + detail, { name: detail, source, port: +key })
        } else if (source === 'unit' && !systemUnits.test(key)) services.set(source + key, { name: key, source })
        else if (source === 'docker') {
            services.set(source + key, { name: key, source })
            if (manage) diagnostics.set(key, { name: key, topics: [] })
        } else {
            const data = diagnostics.get(key)
            if (!data) continue
            if (source === 'log' && [detail, bad, related].every(n => /^\d{1,3}$/.test(n)) && +related <= +bad && +bad <= +detail && +detail <= 200) {
                Object.assign(data, { errors5xx: +detail, badGateway: +bad, badGatewayMentioningPwned: +related })
            }
            if (source === 'git' && /^\d{1,3}$/.test(detail) && +detail <= 100) data.newCommits = +detail
            if (source === 'topic' && ['tooling', 'authentication', 'fixes', 'deployment'].includes(detail) && !data.topics.includes(detail)) data.topics.push(detail)
        }
    }
    return {
        runtimeStatus: partial ? 'partial' : 'verified',
        services: [...services.values()],
        idlePolicy: idlePolicy(header.split('\n').at(-1) || ''),
        diagnostics: manage ? [...diagnostics.values()] : null,
    }
}

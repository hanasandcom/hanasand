import config from '#constants'
import { physicalName } from '../vms/nginxInstances.ts'
import { getLocalLxdInstance, lxdProjectPath, lxdRequest, waitForLxdOperation } from '../vms/lxd.ts'
import { containerId, parseReading } from './policy.ts'

// The guest sees only a login, a service name, a published port and the exact authorized ID.
// Never pass model text, application output or shell fragments to the guest.
export const inspectScript = `
import datetime, json, os, pwd, subprocess, sys
login, service, port, restart = sys.argv[1:]
root = os.path.join(pwd.getpwnam(login).pw_dir, 'apps', service)
def docker(*args):
    return subprocess.check_output(['/usr/bin/docker', *args], timeout=24, stderr=subprocess.DEVNULL).decode().strip()
ids = docker('ps', '--no-trunc', '-q', '--filter', 'label=com.docker.compose.project.working_dir='+root).splitlines()
matches = []
for cid in ids[:32]:
    info = json.loads(docker('inspect', '--type=container', cid))[0]
    labels = info['Config']['Labels']
    if not labels.get('com.docker.compose.project'): continue
    if labels.get('com.docker.compose.project.working_dir') != root: continue
    ports = info['NetworkSettings']['Ports'] or {}
    if any(p.get('HostPort') == port for k, items in ports.items() if k.endswith('/tcp') for p in (items or [])):
        matches.append(info)
if len(ids) > 32 or len(matches) != 1: sys.exit(2)
item = matches[0]
state = item['State']
health = state.get('Health') or {}
if not state['Running'] or state['Paused'] or state['Restarting'] or not health: sys.exit(3)
started = datetime.datetime.fromisoformat(state['StartedAt'][:19]+'+00:00')
age = int((datetime.datetime.now(datetime.timezone.utc)-started).total_seconds())
if restart:
    if restart != item['Id'] or health['Status'] != 'unhealthy' or health['FailingStreak'] < 3 or age < 300: sys.exit(4)
    docker('restart', '--time', '10', restart)
print(json.dumps(dict(id=item['Id'], state=health['Status'], streak=health['FailingStreak'], seconds=age, restarts=item['RestartCount'])))
`

type Exec = { status: string, metadata: { return: number, output?: Record<string, string> } }

export async function inspect(vm: string, service: string, port: string, uuid = '', restart = '') {
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(vm) || !/^[a-z0-9-]{1,48}$/.test(service)
        || !/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535
        || (restart && (!uuid || !containerId.test(restart)))) throw Error('Bad target')
    const machine = await getLocalLxdInstance(vm)
    const identity = machine.config?.['volatile.uuid']
    if (!identity || (uuid && uuid !== identity) || machine.status !== 'Running' || machine.type !== 'virtual-machine'
        || machine.config?.['user.hanasand.delete_after']) throw Error('Instance unavailable')
    const base = '/1.0/instances/' + encodeURIComponent(vm)
    // LXD returns log URLs for the physical guest even when exec used an assigned pool alias.
    const outputBase = '/1.0/instances/' + encodeURIComponent(await physicalName(vm))
    const started = await lxdRequest(base + '/exec', { method: 'POST', timeout: 10000, body: {
        command: ['/usr/bin/timeout', '40', '/usr/bin/python3', '-I', '-c', inspectScript, vm, service, port, restart],
        'record-output': true, 'wait-for-websocket': false, interactive: false,
    } })
    const result = await waitForLxdOperation<Exec>(started.operation, 48)
    const outputs = result?.metadata.metadata?.output || {}
    const valid = (path: string) => path.startsWith(outputBase + '/logs/exec-output/') && /^[\w.-]+$/.test(path.split('/').pop() || '')
        && !path.includes('..') && path.split('/').length === 7
    try {
        const path = outputs['1']
        if (!path || !valid(path) || result?.metadata.status !== 'Success' || result.metadata.metadata.return !== 0) {
            throw Error('No matching Compose container with a Docker health check')
        }
        const response = await fetch('http://localhost' + lxdProjectPath(path, config.lxd_project), {
            unix: config.lxd_socket_path, signal: AbortSignal.timeout(5000),
        } as RequestInit & { unix: string })
        if (!response.ok) throw Error('Missing health result')
        return { uuid: identity, sample: parseReading(await response.text()) }
    } finally {
        for (const path of Object.values(outputs)) {
            if (valid(path)) await lxdRequest(path, { method: 'DELETE', timeout: 5000 }).catch(() => {})
        }
    }
}

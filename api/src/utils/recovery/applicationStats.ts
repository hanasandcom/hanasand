// Only the single container publishing the deployment's approved port is sampled.
// Return counters and event categories. Keep log lines and config inside the guest.
export const statsScript = String.raw`
import json, os, pwd, re, subprocess, sys
login, service, port = sys.argv[1:4]
root = os.path.join(pwd.getpwnam(login).pw_dir, 'apps', service)
def docker(*args):
    return subprocess.check_output(['/usr/bin/docker', *args], timeout=6, stderr=subprocess.DEVNULL).decode().strip()
ids = docker('ps', '--no-trunc', '-q', '--filter', 'label=com.docker.compose.project.working_dir='+root).splitlines()
if not 1 <= len(ids) <= 32 or any(not re.fullmatch('[a-f0-9]{64}', cid) for cid in ids): sys.exit(2)
matches = []
for item in json.loads(docker('inspect', '--type=container', *ids)):
    labels = item['Config']['Labels']
    if not labels.get('com.docker.compose.project') or labels.get('com.docker.compose.project.working_dir') != root: continue
    ports = item['NetworkSettings']['Ports'] or {}
    if any(p.get('HostPort') == port and (len(sys.argv)==4 or p.get('HostIp') in ('127.0.0.1','0.0.0.0'))
           for k, items in ports.items() if k.endswith('/tcp') for p in (items or [])):
        matches.append(item)
if len(matches) != 1: sys.exit(3)
item = matches[0]
cid = item['Id']
if cid not in ids or not item['State']['Running'] or item['State']['Paused'] or item['State']['Restarting']: sys.exit(4)
stats = json.loads(docker('stats','--no-stream','--format','{{json .}}',cid))
def mib(value):
    number, unit = re.fullmatch(r'([0-9.]+)(B|KiB|MiB|GiB|TiB)',value.strip()).groups()
    return round(float(number)*1024**(['B','KiB','MiB','GiB','TiB'].index(unit)-2),3)
if len(sys.argv)>4:
    import http.client, time
    def mb(value):
        number, unit = re.fullmatch(r'([0-9.]+)(B|kB|KB|MB|GB|TB|PB)',value.strip()).groups()
        return round(float(number)*1000**(['B','kB','MB','GB','TB','PB'].index(unit.replace('KB','kB'))-2),6)
    incoming, outgoing = map(mb,stats['NetIO'].split('/'))
    status, latency = 0, None
    client = http.client.HTTPConnection('127.0.0.1',int(port),timeout=2)
    try:
        start = time.monotonic()
        client.request('GET',sys.argv[4],headers={'Connection':'close','User-Agent':'HanasandHealth/1'})
        status = client.getresponse().status
        latency = round((time.monotonic()-start)*1000,1)
    except (OSError,http.client.HTTPException): pass
    finally: client.close()
    print(json.dumps(dict(cpu=float(stats['CPUPerc'].rstrip('%')), memory=mib(stats['MemUsage'].split('/')[0]),
                          incoming=incoming,outgoing=outgoing,status=status,latency=latency)))
    sys.exit(0)
events = []
try:
    with subprocess.Popen(['/usr/bin/docker','logs','--since','15m','--timestamps','--tail','100',cid],
                           stdout=subprocess.PIPE,stderr=subprocess.STDOUT) as process:
        data = process.stdout.read(262145)
        if len(data)>262144: process.kill()
        if process.wait() or len(data)>262144: events = None
        else:
            for line in data.decode(errors='replace').splitlines():
                stamp, _, msg = line.partition(' ')
                if not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z',stamp): continue
                kind = 'error' if re.search(r'\b(error|exception|panic|fatal|5\d\d)\b',msg,re.I) else (
                    'warning' if re.search(r'\b(warn|warning)\b',msg,re.I) else 'other')
                events.append([stamp[:19]+'Z',kind])
except Exception: events = None
print(json.dumps(dict(cpu=float(stats['CPUPerc'].rstrip('%')), memory=mib(stats['MemUsage'].split('/')[0]),
                      restarts=item['RestartCount'], events=events)))
`

export function parseStats(data: string, now = Date.now()) {
    if (data.length > 8192) throw Error('Oversized response')
    const { cpu, memory, restarts, events } = JSON.parse(data)
    if (![cpu, memory, restarts].every(n => Number.isFinite(n) && n >= 0 && n <= 1e9)
        || !Number.isSafeInteger(restarts) || (events !== null && (!Array.isArray(events) || events.length > 100))) {
        throw Error('Invalid statistics')
    }
    const rows = events === null ? null : (events as unknown[]).map(row => {
        if (!Array.isArray(row) || typeof row[0] !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(row[0])
            || !['error', 'warning', 'other'].includes(row[1])) throw Error('Invalid log category')
        const at = Date.parse(row[0])
        if (!(at >= now - 960000 && at <= now + 60000)) throw Error('Invalid log time')
        return { at, kind: row[1] as string }
    })
    return { cpu: Number(cpu), memory: Number(memory), restarts: Number(restarts), events: rows, at: now }
}

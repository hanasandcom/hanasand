import { createHash } from 'node:crypto'

export const digest = (...parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex')

export const fleetScript = String.raw`
import json, os, pwd, subprocess, sys, re
vm, service, port, stack, postgres, redis = sys.argv[1:]
source = os.path.join(pwd.getpwnam(vm).pw_dir, 'apps', service)
project = '/var/lib/hanasand-compose-'+stack
work = 'com.docker.compose.project.working_dir'
scope = 'com.hanasand.scope'
def docker(*args):
    return subprocess.check_output(['/usr/bin/docker',*args],stderr=subprocess.DEVNULL,timeout=5).decode().strip()
ids = set()
for label in [work+'='+source,work+'='+project,scope+'='+postgres,scope+'='+redis]:
    ids.update(docker('ps','-aq','--no-trunc','--filter','label='+label).splitlines())
if not 1<=len(ids)<=40 or not all(re.fullmatch('[a-f0-9]{64}',x) for x in ids): sys.exit(1)
rows = {}
active = {}
networks = {}
consumers = []
gateway = None
for obj in json.loads(docker('container','inspect',*ids)):
    labels = obj['Config']['Labels'] or {}
    state = obj['State']
    running = state['Running'] and not state['Paused'] and not state['Restarting']
    ports = (obj['NetworkSettings'] or {}).get('Ports') or {}
    if not running: ports = obj.get('HostConfig',{}).get('PortBindings') or {}
    if labels.get(scope) in (postgres,redis):
        role = 'postgres' if labels[scope]==postgres else 'redis'
    elif labels.get(work)==source:
        if not any(b.get('HostPort')==port for k,v in ports.items() if k.endswith('/tcp') for b in v or []): continue
        role = 'launch'
    elif labels.get(work)==project:
        role = labels.get('com.docker.compose.service')
        if role not in ('web','worker','database','cache','gateway'): continue
        if role=='gateway' and running:
            bindings = ports.get('80/tcp') or []
            if len(bindings)==1 and bindings[0]['HostIp']=='0.0.0.0': gateway=int(bindings[0]['HostPort'])
    else: continue
    row=rows.setdefault(role,dict(role=role,total=0,running=0,unhealthy=0,restarts=0,cpu=None,memory=None))
    row['total']+=1
    row['restarts']+=obj['RestartCount']
    if running:
        row['running']+=1
        row['unhealthy']+=int(state.get('Health',{}).get('Status')=='unhealthy')
        active[obj['Id']]=role
        links={n.get('NetworkID') for n in ((obj.get('NetworkSettings') or {}).get('Networks') or {}).values()}
        links.discard(None)
        links.discard('')
        networks.setdefault(role,set()).update(links)
        if role in ('web','worker'):
            env=dict(item.split('=',1) for item in obj['Config'].get('Env') or [] if '=' in item)
            targets=[]
            if env.get('PGHOST')=='database': targets.append('database')
            if env.get('REDIS_URL')=='redis://cache:6379/0': targets.append('cache')
            if re.fullmatch(r'postgresql://postgres:[a-f0-9]{64}@postgres:5432/postgres',env.get('DATABASE_URL','')):
                targets.append('postgres')
            if re.fullmatch(r'redis://:[a-f0-9]{64}@redis:6379/0',env.get('REDIS_URL','')): targets.append('redis')
            consumers.append((role,links,targets))
        if role=='gateway': consumers.append((role,links,['web']))
edges=sorted({(role,dest) for role,links,targets in consumers for dest in targets if links & networks.get(dest,set())})
if active:
    try:
        stats=docker('stats','--no-stream','--no-trunc','--format','{{json .}}',*active)
        measured={}
        for line in stats.splitlines():
            stat=json.loads(line)
            match=re.fullmatch(r'([0-9.]+)(B|KiB|MiB|GiB|TiB)',stat['MemUsage'].split('/')[0].strip())
            memory=float(match[1])*1024**(['B','KiB','MiB','GiB','TiB'].index(match[2])-2)
            measured[stat['ID']]=(float(stat['CPUPerc'].rstrip('%')),memory)
        for role,row in rows.items():
            samples=[measured[cid] for cid in active if active[cid]==role]
            if samples: row['cpu'],row['memory']=[round(sum(x),2) for x in zip(*samples)]
    except Exception: pass
print(json.dumps(dict(services=list(rows.values()),gateway=gateway,edges=edges)))
`

const roles = ['launch','web','gateway','worker','postgres','redis','database','cache']
const count = (v: unknown) => Number.isSafeInteger(v) && Number(v)>=0
const metric = (v: unknown) => v===null || (typeof v==='number' && Number.isFinite(v) && v>=0 && v<1e9)
export function parseFleet(text: string) {
    const {services,gateway,edges=[]} = JSON.parse(text)
    if (!Array.isArray(services) || !services.length || services.length>roles.length ||
        (gateway!==null && (!count(gateway) || gateway<1024 || gateway>65535))) throw Error('Invalid response')
    const seen = new Set<string>()
    const rows = services.map(({role,total,running,unhealthy,restarts,cpu,memory})=>{
        if (!roles.includes(role) || seen.has(role) || ![total,running,unhealthy,restarts].every(count)
            || total<1 || total>40 || running>total || unhealthy>running || !metric(cpu) || !metric(memory)) {
            throw Error('Invalid service')
        }
        seen.add(role)
        return {role,total,running,unhealthy,restarts,cpu,memory}
    })
    if (gateway && !rows.some(r=>r.role==='gateway' && r.running===1 && r.total===1)) throw Error('Invalid port')
    if (!Array.isArray(edges) || edges.length>9 || edges.some(edge=>{
        if (!Array.isArray(edge) || edge.length!==2 || !edge.every(key=>rows.some(r=>r.role===key && r.running))) return true
        const [from,to]=edge
        if (from==='gateway') return to!=='web'
        return !['web','worker'].includes(from) || !['postgres','redis','database','cache'].includes(to)
    })) throw Error('Invalid connections')
    return {services:rows,gateway,edges}
}

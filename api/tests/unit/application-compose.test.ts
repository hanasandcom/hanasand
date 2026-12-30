import { test, expect } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { command, reading, type Target } from '../../src/utils/compose/policy.ts'
import { guest } from '../../src/utils/compose/guest.ts'

const target = { vm: 'north', service: 'shop', port: '3000' }
const version = 'a'.repeat(64)
const plan = { workers: 0, cpu: 0.5, memory: 512, volume: false, publicHttp: false, linkedPostgres: false, linkedRedis: false,
    port: 3200, container: 3000, path: '/health', postgres: true, redis: true }
const deploy = { action: 'deploy', version, plan, confirm: 'deploy shop on north at 3200', replicas: 2 }
const parse = (body: unknown, machine: Target = target) => command(body, machine)

test('only bounded actions with an exact confirmation match are accepted', () => {
    expect(parse({ action: 'inspect' })).toEqual({ action: 'inspect' })
    expect(parse(deploy)).toEqual({ action: 'deploy', plan, version, replicas: 2, variables: [] })
    expect(parse({ action: 'stop', version, confirm: 'stop shop on north' })).toEqual({ action: 'stop', version })
    expect(parse({ action: 'scale', version, replicas: 4, confirm: 'scale shop on north to 4' })?.action).toBe('scale')
    for (const invalid of [{...deploy, script: 'ignored'}, {...deploy, confirm: 'deploy'}, {...deploy, version: ''},
        { action: 'inspect', plan }, { action: 'remove' }, {...deploy, replicas: 7}, {...deploy, replicas: 0},
        {...deploy, replicas: '3'}, {...deploy, replicas: 1.5}, { action: 'stop', version, confirm: 'stop shop on other' }]) {
        expect(parse(invalid)).toBeNull()
    }
    for (const change of [{ port: 3000 }, { port: 443 }, { container: 70000 }, { redis: 'true' },
        { path: '//other' }, { path: '/a/..' }, { path: '/a\nb' }, { expose: true }, { volumes: [] }, { image: 'other' }]) {
        expect(parse({ ...deploy, plan: { ...plan, ...change } })).toBeNull()
    }
    for (const change of [{ vm: 'preview-123' }, { vm: '../bad' }, { service: '../other' }, { port: '0' }]) {
        expect(parse({ action: 'inspect' }, { ...target, ...change })).toBeNull()
    }
})

test('guest output never passes through arbitrary fields', () => {
    const state = { stack: null, workers: 0, envNames: [], secretNames: [], image: 'sha256:' + version, version, ready: true, stopped: false, plan, running: 2,
        replicas: 2, operation: 'deploy', outcome: 'completed' }
    expect(reading(JSON.stringify({ ...state, credentials: 'hidden' }))).toEqual(state)
    expect(() => reading(JSON.stringify({ ...state, running: 7 }))).toThrow()
    expect(() => reading(JSON.stringify({ ...state, plan: { ...plan, path: '/a/../b' } }))).toThrow()
})

// Run the real guest state machine with an isolated filesystem and a simulated
// Docker responder. Never launch the VM command or touch a Docker daemon.
test('managed copy validates stale states, readiness, counts, stop and resume without losing credentials', () => {
    const probe = spawnSync('python3', ['-I','-c', simulation], {
        encoding: 'utf8', input: JSON.stringify({ guest, target, deploy }), timeout: 10000,
    })
    expect(probe.stderr).toBe('')
    expect(probe.status).toBe(0)
    const result = JSON.parse(probe.stdout)
    expect(result.counts).toEqual([2, 4, 0, 4])
    expect(result.model.services.gateway.ports).toEqual(['127.0.0.1:3200:80'])
    expect(result.model.services.web.pull_policy).toBe('never')
    expect(result.model.volumes).toEqual({ pgdata: {}, redisdata: {} })
    expect(result.model.services.database.ports).toBeUndefined()
    expect(result.model.services.cache.ports).toBeUndefined()
    expect(result.modified.services.worker.environment.HANASAND_ROLE).toBe('worker')
    expect(result.modified.services.worker.cpus).toBe(1)
    expect(result.modified.services.web.mem_limit).toBe('1024m')
    expect(result.modified.services.gateway.ports).toEqual(['0.0.0.0:3200:80'])
    expect(result.modified.services.web.volumes).toEqual(['appdata:/data'])
})

const simulation = String.raw`
import json, pathlib, os, sys, tempfile, types, subprocess, io, contextlib
from unittest.mock import patch
fixture = json.load(sys.stdin)
image = 'sha256:' + 'b'*64
app = 'c'*64
requested = 0
items = []
def fake(args, **kwargs):
    global items, requested
    assert args[0]=='/usr/bin/docker'
    cmd = args[1:]
    if cmd[0]=='ps':
        out = app if 'working_dir=' in cmd[-1] else '\n'.join(item['Id'] for item in items)
    elif cmd[0]=='container':
        out = json.dumps([{'Id':app,'Image':image,'Mounts':[],'State':{'Running':True},
            'Config':{'Labels':{'com.docker.compose.service':'app'}},
            'NetworkSettings':{'Ports':{'3000/tcp':[{'HostPort':'3000'}]}}}] if cmd[2]==app else items)
    elif cmd[:2]==['image','inspect']:
        out = json.dumps([{'Id':image,'Config':{}}])
    elif cmd[:2]==['image','tag']: out=''
    elif cmd[0]=='stop':
        for item in items: item['State'].update(Running=False,Status='exited')
        out=''
    elif cmd[0]=='compose':
        out=''
        assert 'down' not in cmd and '--volumes' not in cmd
        if 'stop' in cmd:
            for item in items: item['State'].update(Running=False,Status='exited')
        elif 'up' in cmd:
            assert '--no-build' in cmd
            requested = int(cmd[cmd.index('--scale')+1].split('=')[1])
            workers = sum(int(s.split('=')[1]) for s in cmd if s.startswith('worker='))
            host = json.loads(pathlib.Path('compose.json').read_text())['services']['gateway']['ports'][0].split(':')[0]
            revision = json.loads(pathlib.Path('compose.json').read_text())['services']['web']['labels']
            names = ['worker']*workers + ['gateway','database','cache'] + ['web']*requested
            items = [{'Id':'%064x'%i,'Image':image,'State':{'Running':True,'Paused':False,'Status':'running','Health':{'Status':'healthy'}},
                'NetworkSettings':{'Ports':{'80/tcp':[{'HostIp':host,'HostPort':'3200'}]}},
                'Config':{'Labels':{**revision,'com.docker.compose.service':name,'com.docker.compose.project.working_dir':os.getcwd()}}}
                for i,name in enumerate(names)]
        else: assert 'config' in cmd
    else: raise AssertionError('unrecognized command')
    return types.SimpleNamespace(stdout=out.encode())
with tempfile.TemporaryDirectory() as folder:
    folder = os.path.realpath(folder)
    source = fixture['guest'].replace("Path('/var/lib')", 'Path('+repr(folder)+')').replace('os.getuid()==0','True')
    source = source.replace('meta.st_uid==0','meta.st_uid==os.getuid()')
    assert "Path('/var/lib')" in fixture['guest'] and 'subprocess.run' in source
    def call(payload):
        sys.argv = ['test',json.dumps(fixture['target']),json.dumps(payload),json.dumps('a'*40)]
        buf = io.StringIO()
        with patch('subprocess.run',side_effect=fake),patch('pwd.getpwnam',return_value=types.SimpleNamespace(pw_dir=folder)),contextlib.redirect_stdout(buf):
            namespace = {}
            try: exec(source,namespace)
            except SystemExit: pass
            finally:
                if 'lock' in namespace: os.close(namespace['lock'])
        return json.loads(buf.getvalue())
    state = call({'action':'inspect'})
    start = dict(fixture['deploy'],version=state['version'])
    state = call(start)
    counts = [state['running']]
    secret = pathlib.Path('db-password').read_text()
    assert secret not in json.dumps(state)
    try: call(start)
    except RuntimeError: pass
    else: raise AssertionError('replayed deployment')
    for action in ['scale','stop','resume']:
        state = call(dict(action=action,version=state['version'],replicas=4))
        counts.append(state['running'])
        assert state['outcome']=='completed'
    assert secret == pathlib.Path('db-password').read_text()
    model = json.loads(pathlib.Path('compose.json').read_text())
    state = call(dict(action='stop',version=state['version']))
    updated = dict(state['plan'],workers=2,cpu=1,memory=1024,volume=True,publicHttp=True)
    state = call(dict(action='configure',version=state['version'],plan=updated,replicas=3))
    assert state['workers']==2 and state['running']==3 and state['ready']
    assert state['version']==call({'action':'inspect'})['version']
    for item in items: item['NetworkSettings']['Ports']['80/tcp'][0]['HostIp']='127.0.0.1'
    assert not call({'action':'inspect'})['ready']
    modified = json.loads(pathlib.Path('compose.json').read_text())
    print(json.dumps(dict(counts=counts,model=model,modified=modified)))
`

test('explicit public consent, file names and resource bounds', () => {
    const open = { ...deploy, plan: { ...plan, publicHttp: true } }
    expect(parse(open)).toBeNull()
    expect(parse({ ...open, confirm: open.confirm + ' public HTTP' })?.action).toBe('deploy')
    for (const change of [{cpu: 8}, {workers: 5}, {memory: -1}, {volume: '/host'}, {linkedRedis: true}]) {
        expect(parse({ ...deploy, plan: { ...plan, ...change } })).toBeNull()
    }
    for (const key of ['LD_PRELOAD','APP_BAD_FILE','APP_DATA_DIR','APP_../other']) {
        expect(parse({ ...deploy, variables: [{key,value: 'test', secret: true}] })).toBeNull()
    }
    expect(parse({ ...deploy, variables: [{ key: 'APP_KEY', value: 'test', secret: true }] })?.action).toBe('deploy')
})

test('linked services require scoped markers and an isolated bridge', () => {
    const source = guest.split('import fcntl,')[0].replaceAll('Path(\'/var/lib\')','base').replaceAll('meta.st_uid==0','meta.st_uid==os.getuid()')
    const result = spawnSync('python3',['-I','-c',source + `
import tempfile,hashlib,json,os,stat,re
from pathlib import Path
def require(value): assert value
target=dict(vm="north",service="shop")
command=dict(databaseScopes=dict(postgres="a"*64))
network=database_network()
application_ids=["web"]
info=dict(Name=network,Driver="bridge",Internal=True,Labels={"com.hanasand.db":network},Containers={"web":{"Name":"web"},"db":{"Name":network+"-postgres"}})
container=dict(Id="db",State=dict(Running=True),Config=dict(Labels={"com.hanasand.scope":"a"*64}))
def docker(*args): return json.dumps([info if args[0]=="network" else container])
def verify(valid):
    try: verify_databases(dict(linkedPostgres=True))
    except AssertionError: assert not valid
    else: assert valid
with tempfile.TemporaryDirectory() as directory:
    os.umask(0o077)
    base=Path(directory)
    folder=base/network/"postgres"
    folder.mkdir(parents=True)
    (folder/"scope").write_text("a"*64)
    (folder/"connect.env").write_text("DATABASE_URL=postgresql://postgres:"+"a"*64+"@postgres:5432/postgres")
    verify(True)
    info["Containers"]["other"]={"Name":"unknown"}
    verify(False)
    del info["Containers"]["other"]
    (folder/"scope").write_text("c"*64)
    verify(False)
    (folder/"scope").write_text("a"*64)
    container["Config"]["Labels"]["com.hanasand.scope"]="f"*64
    verify(False)
`])
    expect(result.status).toBe(0)
})

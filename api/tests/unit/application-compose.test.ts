import { test, expect } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { command, reading, type Target } from '../../src/utils/compose/policy.ts'
import { guest } from '../../src/utils/compose/guest.ts'

const target = { vm: 'north', service: 'shop', port: '3000' }
const version = 'a'.repeat(64)
const plan = { port: 3200, container: 3000, path: '/health', postgres: true, redis: true }
const deploy = { action: 'deploy', version, plan, confirm: 'deploy shop on north at 3200', replicas: 2 }
const parse = (body: unknown, machine: Target = target) => command(body, machine)

test('only bounded actions with an exact confirmation match are accepted', () => {
    expect(parse({ action: 'inspect' })).toEqual({ action: 'inspect' })
    expect(parse(deploy)).toEqual({ action: 'deploy', plan, version, replicas: 2 })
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
    const state = { image: 'sha256:' + version, version, ready: true, stopped: false, plan, running: 2,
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
    elif cmd[0]=='compose':
        out=''
        assert 'down' not in cmd and '--volumes' not in cmd
        if 'stop' in cmd:
            for item in items: item['State'].update(Running=False,Status='exited')
        elif 'up' in cmd:
            assert '--no-recreate' in cmd and '--no-build' in cmd
            requested = int(cmd[cmd.index('--scale')+1].split('=')[1])
            names = ['gateway','database','cache'] + ['web']*requested
            items = [{'Id':'%064x'%i,'Image':image,'State':{'Running':True,'Paused':False,'Status':'running','Health':{'Status':'healthy'}},
                'Config':{'Labels':{'com.docker.compose.service':name,'com.docker.compose.project.working_dir':os.getcwd()}}}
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
    print(json.dumps(dict(counts=counts,model=json.loads(pathlib.Path('compose.json').read_text()))))
`

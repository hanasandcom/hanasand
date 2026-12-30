import { test, expect } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { command } from '../../src/utils/compose/policy.ts'
import { guestConfig } from '../../src/utils/compose/guestConfig.ts'
import { rollout } from '../../src/utils/continuous/rollout.ts'

test('only the worker can issue advance and following requires typed consent',()=>{
    const target={vm:'north',service:'shop',port:'3030'}
    const cmd={action:'follow',version:'a'.repeat(64),confirm:'follow shop on north'}
    expect(command(cmd,target)?.action).toBe('follow')
    expect(command({...cmd,action:'advance',confirm:'advance shop on north'},target)).toBeNull()
    expect(command({...cmd,confirm:''},target)).toBeNull()
})

test('replace only web and worker, verify three probes and restore image on failure',()=>{
    const result=spawnSync('python3',['-I','-c',guestConfig+rollout+String.raw`
import json,os,tempfile,secrets,time
from pathlib import Path
time.sleep=lambda n: None
candidate='sha256:'+'a'*64
original='sha256:'+'b'*64
command=dict(previous=original,image=candidate,stack='stack')
before=dict(stack='stack',ready=True)
application_ids=['worker']
observed=[dict(Id='worker',RestartCount=0,Config=dict(Labels={'com.docker.compose.service':'worker'})),
          dict(Id='gateway',State=dict(Health=dict(Status='healthy')),Config=dict(Labels={'com.docker.compose.service':'gateway'}))]
def source(): return candidate,'id'
def require(c): assert c
def save(): Path('state.json').write_text(json.dumps(state))
def health(): return dict(ready=True)
def docker(*args):
    if args[:2]==('image','inspect'): return json.dumps([dict(Id=tags[args[2]])])
    if args[:2]==('image','tag'): tags[args[3]]=args[2]
    elif args[0]=='compose':
        assert args[-2:]==('web','worker') and '--no-deps' in args and '--force-recreate' in args
        assert 'worker=2' in args and 'web=3' in args and 'down' not in args
        assert json.loads(Path('compose.json').read_text())==topology(state)
        attempts.append(state['image'])
    elif args[0]=='exec':
        assert args[1:3]==('gateway','wget') and args[-1]=='http://127.0.0.1/check'
        if fail and state['image']==candidate: raise RuntimeError()
        checks.append(state['image'])
    else: raise AssertionError()
with tempfile.TemporaryDirectory() as folder:
    os.chdir(folder)
    for fail in (True,False):
        checks, attempts, tags=[],[],{'test:web':original}
        plan=dict(container=3000,port=3200,workers=2,volume=True,path='/check',postgres=True,redis=True)
        state=dict(image=original,plan=plan,replicas=3,workerService=True,project='test',secretNames=['APP_KEY'])
        Path('gateway.conf').write_text(gateway(3000))
        Path('value-APP_KEY').write_text('sample')
        Path('compose.json').write_text(json.dumps(topology(state)))
        advance()
        expected=original if fail else candidate
        assert state['image']==expected and tags['test:web']==expected
        assert state['operation']==('rollback' if fail else 'advance')
        assert state['outcome']=='completed' and tags['test:previous']==original
        assert checks==[expected]*3 and attempts==([candidate,original] if fail else [candidate])
        assert Path('value-APP_KEY').read_text()=='sample' and state['plan']==plan
`])
    expect(result.stderr.toString()).toBe('')
    expect(result.status).toBe(0)
})

import { expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { fleetScript,parseFleet } from '../../src/utils/recovery/fleet.ts'

test('guest inventory aggregates exactly the requested web replicas and keeps credentials private',()=>{
    const script = fleetScript.replace('pwd.getpwnam(vm).pw_dir','\'/home/north\'').replace('ids = set()',`
def docker(*args):
    if args[0]=='ps': return 'a'*64+'\\n'+'b'*64
    if args[0]=='container':
        return json.dumps([dict(Id=c*64,Config=dict(Env=['SECRET=hidden'],Labels={
            work:project,'com.docker.compose.service':'web'}),State=dict(Running=True,Paused=False,Restarting=False),
            NetworkSettings={},RestartCount=1) for c in 'ab'])
    return '\\n'.join(json.dumps(dict(ID=c*64,MemUsage='8MiB / 512MiB',CPUPerc='3.1%')) for c in 'ab')
ids = set()`)
    const output=spawnSync('python3',['-I','-c',script,'north','web','8000','stack','pg','redis'],{encoding:'utf8'})
    expect(output.status).toBe(0)
    expect(output.stdout).not.toContain('hidden')
    expect(parseFleet(output.stdout).services).toEqual([{role:'web',running:2,total:2,cpu:6.2,memory:16,restarts:2,unhealthy:0}])
})
test('rejects an invented gateway, duplicate roles and malformed service counts',()=>{
    const row={role:'web',running:1,total:1,cpu:0,memory:1,restarts:0,unhealthy:0}
    for (const data of [{gateway:8080,services:[row]},{gateway:null,services:[row,row]},
        {gateway:null,services:[{...row,running:2}]}]) expect(()=>parseFleet(JSON.stringify(data))).toThrow()
})

test('shows configured dependencies only on shared networks without exposing guest settings',()=>{
    const script=fleetScript.replace('pwd.getpwnam(vm).pw_dir',"'/'").replace('ids = set()',`
def docker(*args):
    if args[0]=='ps': return '\\n'.join(c*64 for c in 'abc')
    if args[0]=='container':
        return json.dumps([dict(Id=c*64,Config=dict(Env=['PGHOST=database','REDIS_URL=redis://cache:6379/0'],Labels={
            work:project,'com.docker.compose.service':role}),State=dict(Running=True,Paused=False,Restarting=False),
            NetworkSettings=dict(Networks=dict(test=dict(NetworkID=network))),RestartCount=0)
            for c,role,network in [('a','web','private'),('b','database','private'),('c','cache','isolated')]])
    return '\\n'.join(json.dumps(dict(ID=c*64,MemUsage='8MiB / 512MiB',CPUPerc='3.1%')) for c in 'abc')
ids = set()`)
    const result=spawnSync('python3',['-I','-c',script,'north','web','8000','stack','pg','redis'],{encoding:'utf8'})
    expect(result.status).toBe(0)
    expect(result.stdout).not.toMatch(/private|isolated|redis:\/\//)
    const data=parseFleet(result.stdout)
    expect(data.edges).toEqual([['web','database']])
    for (const edges of [[['web','redis']],[['database','web']]]) {
        expect(()=>parseFleet(JSON.stringify({...data,edges}))).toThrow()
    }
})

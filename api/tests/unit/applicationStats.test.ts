import { expect, test } from 'bun:test'
import { parseTelemetry, safePath } from '../../src/utils/telemetry/model.ts'
import { parseStats, statsScript } from '../../src/utils/recovery/applicationStats.ts'

const stamp = '2026-12-30T01:00:00Z'
const now = Date.parse(stamp)
const data = { cpu: 116, memory: 128, restarts: 2, events: [[stamp, 'error']] }

test('returns only allowlisted telemetry even if guest adds fields', () => {
    expect(parseStats(JSON.stringify({ ...data, raw: 'secret', events: [[stamp, 'error', 'secret']] }), now))
        .toEqual({ ...data, at: now, events: [{ at: now, kind: 'error' }] })
    expect(parseStats(JSON.stringify({ ...data, events: null }), now).events).toBeNull()
})

test('rejects invalid counter, size, time and category', () => {
    for (const diff of [{ memory: -1 }, { restarts: 0.5 }, { cpu: '4%' }, { events: [[stamp, 'secret']] },
        { events: [['2001-01-01T00:00:00Z', 'error']] }, { events: Array(101).fill([stamp, 'error']) }, { raw: 'x'.repeat(9000) }]) {
        expect(() => parseStats(JSON.stringify({ ...data, ...diff }), now)).toThrow()
    }
})

const fixture = `
import json, subprocess, pwd, sys, io, types
mode = sys.argv.pop()
pwd.getpwnam = lambda _: types.SimpleNamespace(pw_dir='/home/vm')
def call(args, **kwargs):
    assert args[0]=='/usr/bin/docker'
    if args[1]=='ps':
        return ('a'*64+'\\n'+'b'*64).encode()
    if args[1]=='inspect':
        def item(letter, port):
            return dict(Id=letter*64,Config=dict(Labels={'com.docker.compose.project':'test',
                'com.docker.compose.project.working_dir':'/home/vm/apps/'+('wrong' if mode=='wrong' else 'svc')}),
                NetworkSettings=dict(Ports={'80/tcp':[dict(HostPort=port,HostIp='127.0.0.1')]}),
                State=dict(Running=True,Paused=False,Restarting=False),RestartCount=2)
        return json.dumps([item('a','8000'),item('b','8000' if mode=='ambiguous' else '8001')]).encode()
    assert args[1]=='stats' and args[-1]=='a'*64
    return json.dumps(dict(NetIO='100kB / 1.5GB', CPUPerc='116%', MemUsage='0.125GiB / 8GiB')).encode()
subprocess.check_output=call
class Logs:
    def __init__(self,args,**kwargs):
        assert args[1]=='logs' and args[-1]=='a'*64
        self.stdout=io.BytesIO(b'2026-12-30T01:00:00.000000000Z ERROR secret')
    def __enter__(self): return self
    def __exit__(self,*args): pass
    def wait(self): return 0
subprocess.Popen=Logs
`

function guest(mode: string) {
    return Bun.spawnSync(['python3', '-I', '-c', fixture + statsScript, 'vm', 'svc', '8000', mode])
}

test('guest selects only the port owner and converts memory without exporting logs', () => {
    const result = guest('ok')
    expect(result.exitCode).toBe(0)
    expect(JSON.parse(result.stdout.toString())).toEqual(data)
})

test('guest refuses wrong working directory and ambiguous ports', () => {
    for (const mode of ['ambiguous', 'wrong']) {
        const result = guest(mode)
        expect(result.exitCode).toBe(3)
        expect(result.stdout.toString()).toBe('')
    }
})

const http = `
import http.client
class Client:
    def __init__(self,host,port,timeout):
        assert (host,port,timeout)==('127.0.0.1',8000,2)
    def request(self,method,path,headers):
        assert (method,path)==('GET','/health')
        if mode=='fail': raise OSError()
    def getresponse(self): return types.SimpleNamespace(status=503)
    def close(self): pass
http.client.HTTPConnection=Client
`

test('scheduled checks use loopback, include Docker network totals, and omit log data', () => {
    for (const mode of ['ok','fail']) {
        const result = Bun.spawnSync(['python3','-I','-c',fixture + http + statsScript,'vm','svc','8000','/health',mode])
        expect(result.exitCode).toBe(0)
        const data = parseTelemetry(result.stdout.toString())
        expect(data.status).toBe(mode === 'ok' ? 503 : 0)
        expect(data.latency === null).toBe(mode === 'fail')
        expect(data.incoming).toBe(0.1)
        expect(data.outgoing).toBe(1500)
        expect(result.stdout.toString()).not.toContain('events')
    }
})

test('scheduled checks reject unsanctioned paths and forged metrics', () => {
    for (const path of ['//', '/admin', '/status?x', 'https://example.com', '/api/health\r\n']) expect(safePath(path)).toBe(false)
    for (const path of ['/', '/health', '/api/health', '/readyz']) expect(safePath(path)).toBe(true)
    const values = { cpu: 10, memory: 12, incoming: 0, outgoing: 4, status: 200, latency: 1 }
    for (const diff of [{ status: 0 }, { status: 800 }, { incoming: -1 }, { latency: null }, { outgoing: '0' }]) {
        expect(() => parseTelemetry(JSON.stringify({ ...values, ...diff }))).toThrow()
    }
})

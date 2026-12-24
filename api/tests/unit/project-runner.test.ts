import { expect, test } from 'bun:test'
import { randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { projectScript } from '../../src/utils/vms/projectRunner.ts'

const image = 'ha-' + randomBytes(8).toString('hex') + ':' + randomBytes(32).toString('hex')
const files = [
    { path: 'package.json', content: JSON.stringify({
        scripts: { build: 'next build' }, dependencies: { next: '16.2.4', react: '19.2.5', 'react-dom': '19.2.5' },
    }) },
    { path: 'pages/index.js', content: 'export default function Home(){return <main>Runner smoke test</main>}' },
    { path: 'next.config.js', content: 'module.exports={experimental:{cpus:1}}' },
]
const vm = { name: 'demo', status: 'Running', config: {} }
const lxc = `#!/usr/bin/env python3
import os,sys,json
args=sys.argv[1:]
if args[0]=="list":
    print(os.environ["ROWS"])
else:
    assert args[:3]==["exec","--mode","non-interactive"]
    assert args[4:11]==["--","timeout","-k","5","445","python3","-c"]
    with open(os.environ["CALLS"],"a") as f: f.write(args[3]+"\\n")
    os.execvp("python3",args[9:])
`
const docker = `#!/usr/bin/env python3
import os,sys,json,pathlib
args=sys.argv[1:]
with open(os.environ["CALLS"],"a") as f:
    f.write(json.dumps(args)+"\\n")
    if args[0]=="build":
        f.write(pathlib.Path(args[args.index("-f")+1]).read_text())
        assert pathlib.Path(args[-1],"pages/index.js").is_file()
    if args[0]=="compose": f.write(pathlib.Path(args[args.index("-f")+1]).read_text())
if args[0]=="run": sys.exit(int(os.environ["CODE"]))
if args[0]=="image": print("sha256:test")
if args[0]=="compose" and "ps" in args: print("abc")
if args[0]=="compose" and "port" in args: print("0.0.0.0:3100")
if args[0]=="inspect": print("sha256:test")
`

function run(rows: unknown[], cmd = '', code = 0, deploy = false, real = false) {
    const dir = mkdtempSync(join(tmpdir(), 'project-runner-'))
    try {
        const log = join(dir, 'calls')
        writeFileSync(log, '')
        writeFileSync(join(dir, 'lxc'), lxc, { mode: 0o700 })
        if (!real) {
            writeFileSync(join(dir, 'docker'), docker, { mode: 0o700 })
            writeFileSync(join(dir, 'sitecustomize.py'), `import http.client
class Fake:
    def __init__(self,*args,**kwargs): self.status=200
    def request(self,*args): pass
    def getresponse(self): return self
    def close(self): pass
http.client.HTTPConnection=Fake
`)
        }
        const input = projectScript('demo', files, cmd, image, deploy, 3100)
        const result = spawnSync('python3', ['-'], {
            input, encoding: 'utf8', timeout: real ? 460000 : 10000,
            env: { PATH: dir + ':' + process.env.PATH, HOME: dir, PYTHONPATH: dir, CALLS: log,
                ROWS: JSON.stringify(rows), CODE: String(code) },
        })
        if (result.status !== 0) throw new Error(result.stderr || String(result.error))
        return { result: JSON.parse(result.stdout), log: readFileSync(log, 'utf8') }
    } finally { rmSync(dir, { recursive: true, force: true }) }
}

test('rejects unsafe targets, project paths and tags before dispatch', () => {
    for (const path of ['../foo', '/etc/foo', '.env.local', 'x/.npmrc', '.git/config', 'a/../b']) {
        expect(() => projectScript('demo', [...files, { path, content: '' }], '', image, false, 3100)).toThrow()
    }
    expect(() => projectScript('warmv-abcdef', files, '', image, false, 3100)).toThrow()
    expect(() => projectScript('demo', files, '', 'latest', true, 3100)).toThrow()
    expect(() => projectScript('demo', files, '', image, true, 80)).toThrow()
})

test('ambiguous, stopped and unassigned guests never execute', () => {
    for (const rows of [[vm, vm], [{ ...vm, status: 'Stopped' }], [{ ...vm, name: 'warmv-abcdef' }]]) {
        const { result, log } = run(rows)
        expect(result.ok).toBe(false)
        expect(log).toBe('')
    }
})

test('only assigned guest executes the build, offline command and final tag', () => {
    const config = { 'user.hanasand.nginx_pool': 'assigned', 'user.hanasand.claimed_name': 'demo' }
    const { result, log } = run([{ ...vm, name: 'warmv-123abc', config }], 'node --version')
    expect(result.ok).toBe(true)
    expect(log.startsWith('warmv-123abc')).toBe(true)
    expect(log).toContain('RUN --network=none npm run build')
    expect(log).toContain('--network=none')
    expect(log).toContain('node --version')
    expect(log).toContain('["tag"')
    expect(log).not.toContain('compose')
})

test('failed or timed-out tests prevent publication', () => {
    const { result, log } = run([vm], 'exit 124', 124)
    expect(result).toMatchObject({ ok: false, timedOut: true, exitCode: 124 })
    expect(log).not.toContain('["tag"')
    expect(log).toContain('["image", "rm"')
})

test('Compose deployment ignores source and test command, verifies image and HTTP', () => {
    const { result, log } = run([vm], 'should-never-run', 0, true)
    expect(result.ok).toBe(true)
    expect(log).not.toContain('should-never-run')
    expect(log).toContain('--no-build')
    expect(log).toContain(image)
    expect(log).not.toContain('volumes')
    expect(log).toContain('127.0.0.1:3100:3000')
    expect(result.output).toContain('HTTP 200')
})

test.skipIf(process.env.HA_RUNNER_DOCKER_TEST !== '1')('real disposable Next build, test and HTTP smoke', () => {
    try {
        const { result } = run([vm], 'test -f .next/BUILD_ID', 0, false, true)
        if (!result.ok) throw new Error(result.output)
        const smoke = 'node node_modules/next/dist/bin/next start -H 127.0.0.1 & sleep 5; '
            + 'node -e \'fetch("http://127.0.0.1:3000").then(r=>r.text()).then(t=>process.exit(t.includes("Runner smoke test")?0:1))\''
        const check = spawnSync('docker', ['run', '--rm', '--network=none', image, 'timeout', '30', 'sh', '-c', smoke])
        expect(check.status).toBe(0)
    } finally { spawnSync('docker', ['image', 'rm', image]) }
}, 510000)

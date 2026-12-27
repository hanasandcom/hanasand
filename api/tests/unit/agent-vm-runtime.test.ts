import { expect, mock, test } from 'bun:test'
import { buildRuntimeProbe, parseRuntimeProbe } from '../../src/utils/vms/agentRuntimeProbe.ts'
import { guestInventory } from '../../src/utils/vms/agentGuestProbe.ts'

let queue: null | string | Error = null
let sshResult = ''
mock.module('#db', () => ({
    withDatabaseAdvisoryLock: mock(),
    identityQueryOnce: mock(),
    default: async (sql: string) => {
        if (sql.includes('vm_public_ports')) return { rows: [{ name: 'test', id: '1', guest_port: 3000, route_type: 'http' }] }
        if (queue instanceof Error) throw queue
        return { rows: queue ? [{ time: queue }] : [] }
    },
}))
mock.module('#utils/hostSshTransport.ts', () => ({
    hostConsoleNames: ['inspur', 'ovh'],
    inspectHost: mock(),
    targetFor: (name: string) => ({ name }),
    runSshCommand: async () => sshResult,
}))
const { inspectAgentVmRuntime, readShutdownQueue } = await import('../../src/utils/vms/agentRuntime.ts')
const vm = { name: 'example', primary_host: 'ovhcloud' }

test('validates the host command boundary and compiles the fixed probes without running them', () => {
    expect(() => buildRuntimeProbe('-bad', true)).toThrow()
    expect(() => buildRuntimeProbe('demo;other', true)).toThrow()
    const input = buildRuntimeProbe('demo', false)
    expect(input).toContain('\'inventory\'')
    expect(Bun.spawnSync(['python3', '-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { stdin: Buffer.from(input) }).exitCode).toBe(0)
    expect(Bun.spawnSync(['sh', '-n'], { stdin: Buffer.from(guestInventory) }).exitCode).toBe(0)
})

test('a configured route does not prove an active guest listener', async () => {
    sshResult = 'running\nprotected\nguest\nunit ssh\nsocket 22 sshd\ncomplete'
    expect(await inspectAgentVmRuntime(vm, false)).toMatchObject({
        runtimeStatus: 'verified', services: [], diagnostics: null, idlePolicy: { state: 'protected' },
        configuredRoutes: [{ id: '1', name: 'test', type: 'http', port: 3000, hostname: 'test.hanasand.com' }],
    })
    sshResult = 'lost connection'
    expect(await inspectAgentVmRuntime(vm, false)).toMatchObject({ runtimeStatus: 'unavailable', services: null })
    expect(parseRuntimeProbe('stopped', true).runtimeStatus).toBe('stopped')
    expect(parseRuntimeProbe('running\nguest\npartial\ncomplete', true).runtimeStatus).toBe('partial')
    expect(parseRuntimeProbe('running\nguest\nsocket 70000 ssh\ncomplete', true).runtimeStatus).toBe('partial')
})

test('only managers see bounded diagnostic aggregates and no raw guest log lines or unexpected fields escape', () => {
    const output = [
        'running', 'idle 300 900 1797630000 1797630300', 'guest', 'docker app', 'socket 3000 node',
        'unit agent', 'log app 20 7 5', 'git app 4', 'topic app tooling', 'topic app arbitrary',
        'log app 500 400 300', 'SECRET_TOKEN=hidden', 'complete',
    ].join('\n')
    expect(parseRuntimeProbe(output, false).diagnostics).toBeNull()
    const data = parseRuntimeProbe(output, true)
    expect(data.services).toHaveLength(3)
    expect(data.diagnostics).toEqual([{ name: 'app', errors5xx: 20, badGateway: 7, badGatewayMentioningPwned: 5, newCommits: 4, topics: ['tooling'] }])
    expect(JSON.stringify(data)).not.toContain('hidden')
    expect(data.idlePolicy).toMatchObject({ state: 'conditional', graceSeconds: 300, minimumAgeSeconds: 900, eligibleAtIfStillIdle: new Date(1797630300000).toISOString() })
})

test('does not invent an idle deadline before the watchdog observes inactivity or treat a failed queue read as empty', async () => {
    expect(parseRuntimeProbe('running\nidle 300 900 0 0\nguest\ncomplete', true).idlePolicy).toMatchObject({ eligibleAtIfStillIdle: null })
    queue = null
    expect((await readShutdownQueue(vm.name)).shutdownSchedule).toBe('none')
    queue = '2026-12-18T23:50:00Z'
    expect(await readShutdownQueue(vm.name)).toEqual({ shutdownSchedule: 'queued', shutdownAt: '2026-12-18T23:50:00.000Z' })
    queue = new Error('DB unavailable')
    expect((await readShutdownQueue(vm.name)).shutdownSchedule).toBe('unavailable')
})

test('the guest script recognizes a live listener, unit and Docker errors without exporting logs', () => {
    const mockGuest = String.raw`
ss() { echo 'tcp LISTEN 0 512 0.0.0.0:8080 0.0.0.0:* users:(("node",pid=1,fd=19))'; }
systemctl() { echo "example.service loaded active running Example"; }
timeout() { shift; "$@"; }
docker() {
    case "$1" in
        ps) echo 112233 ;;
        inspect) if [ "$3" = '{{.Name}}' ]; then echo '/app'; fi ;;
        logs) echo "502 pwned unavailable PRIVATE"; echo "500" ;;
    esac
}
`
    const result = Bun.spawnSync(['sh', '-s', '--', 'diagnostics'], { stdin: Buffer.from(mockGuest + guestInventory) })
    expect(result.exitCode).toBe(0)
    const output = result.stdout.toString()
    expect(output).not.toContain('PRIVATE')
    expect(output).toContain('socket 8080 node')
    expect(output).toContain('unit example')
    expect(output).toContain('docker app')
    expect(output).toContain('log app 2 1 1')
})

test('retains configured watchdog timing when the idle clock is unknown and prefers fresh state', () => {
    const input = 'running\npolicy 300 900'
    expect(parseRuntimeProbe(input + '\nguest\ncomplete', false).idlePolicy).toMatchObject({
        graceSeconds: 300, minimumAgeSeconds: 900, eligibleAtIfStillIdle: null,
    })
    expect(parseRuntimeProbe(input + '\nidle 300 900 1000 1300\nguest\ncomplete', false).idlePolicy).toMatchObject({
        eligibleAtIfStillIdle: new Date(1300000).toISOString(),
    })
})

test('reads only the selected instance clock from the root-owned cron mount', () => {
    const source = buildRuntimeProbe('example', false)
    const probe = source.slice(0, source.indexOf('process = subprocess.Popen'))
    const fixture = `
time.time = lambda: 1800000000
def read(*args):
    if args[0]=='lxc': return json.dumps([dict(name='warmv-abc123',config={'user.hanasand.nginx_pool':'assigned','user.hanasand.claimed_name':'example'},status='Running')])
    if args[0]=='stat': return '1799999995'
    if args[1]=='inspect':
        return 'LXC_WATCHDOG_PROTECTED=other\\nLXC_WATCHDOG_DRY_RUN=false\\nLXC_WATCHDOG_IDLE_SECONDS=300\\nLXC_WATCHDOG_MIN_AGE_SECONDS=900\\nLXC_WATCHDOG_STATE_DIR=/home/hanasand/internal/data/cron'
    assert args[:4]==('docker','exec','internal_cron','awk') and 'target=warmv-abc123' in args
    assert args[-1]=='/usr/src/app/data/cron/lxc_idle_watchdog_state.tsv'
    return subprocess.check_output(['awk',*args[4:-1]],text=True,input='state-version-2\\nother\\t1799999900\\nwarmv-abc123\\t1799999980\\tprivate reason\\n')
`
    const result = Bun.spawnSync(['python3', '-c', probe.replace('instances =', fixture + 'instances =')])
    expect(result.exitCode).toBe(0)
    expect(result.stdout.toString().trim()).toEndWith('idle 300 900 1799999980 1800000280')
})

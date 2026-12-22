import { expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { workloadScript } from '../../src/utils/vms/agentWorkload'

function simulate(vm?: string, ambiguous = false) {
    const command = 'printf "%s" "hello world"'
    const script = workloadScript(vm, command, false)
    const stub = `
import io, subprocess, json
from unittest.mock import patch, MagicMock
row=dict(name="instance-1",config={"user.hanasand.claimed_name":"demo"},status="Running")
def read(args,**kw):
    if args[:2]==["lxc","list"]: return json.dumps([row]*${ambiguous ? 2 : 1})
    raise AssertionError(args)
def output(args,**kw):
    return "24" if "version" in args else read(args)
proc=MagicMock()
proc.stdout=io.BytesIO(b"hello world")
proc.wait.return_value=0
with patch.object(subprocess,"check_output",side_effect=output),patch.object(subprocess,"Popen") as run:
    run.return_value.__enter__.return_value=proc
    exec(compile(${JSON.stringify(script)},"task","exec"))
    print(json.dumps(run.call_args.args[0]))
`
    return spawnSync('python3', ['-I', '-c', stub], { encoding: 'utf8' })
}
for (const vm of [undefined, 'demo']) {
    test('isolates the command on ' + (vm || 'host'), () => {
        const result = simulate(vm)
        expect(result.status).toBe(0)
        const [receipt, argv] = result.stdout.trim().split('\n').map(line => JSON.parse(line))
        expect(receipt.output).toBe('hello world')
        expect(argv.slice(0, argv.indexOf('docker'))).toEqual(vm ? ['lxc', 'exec', '--mode', 'non-interactive', 'instance-1', '--'] : [])
        for (const flag of ['--network=none', '--read-only', '--cap-drop=ALL', '--user=101:101']) expect(argv).toContain(flag)
        expect(argv.slice(-3)).toEqual(['sh', '-c', 'printf "%s" "hello world"'])
    })
}
test('rejects ambiguous and invalid destinations', () => {
    expect(simulate('demo', true).stderr).toContain('Unavailable VM')
    expect(() => workloadScript('--bad', 'pwd', false)).toThrow()
    expect(() => workloadScript('demo', 'x'.repeat(8193), false)).toThrow()
})

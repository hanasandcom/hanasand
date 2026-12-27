import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'

// Only the host deployment runner can write this read-only release mount.
const base = process.env.HANASAND_RELEASE_COMMIT!
const root = '/releases/' + base
function revision(name: string) {
    const rev = readFileSync(root + '/' + name, 'utf8').trim()
    if (!/^[a-f0-9]{40}$/.test(rev)) throw new Error('Invalid release')
    return rev
}
function report(value: string) {
    writeFileSync('/run/api-rollout.tmp', value + '\n')
    renameSync('/run/api-rollout.tmp', '/run/api-rollout')
}
function launch(rev: string, port: number, prepare: boolean) {
    const entry = (rev === base ? '/app' : root + '/' + rev) + '/src/index.ts'
    const child = Bun.spawn([process.execPath, '--no-env-file', entry], {
        env: { ...process.env, PORT: String(port), HANASAND_RELEASE_COMMIT: rev,
            API_PREPARE_RELEASE: prepare ? '1' : '0' },
        stdout: 'inherit', stderr: 'inherit',
        ipc(message) {
            if (message === 'activated' && live.child === child) report('live ' + rev)
        },
    })
    void child.exited.then(() => {
        if (live.child === child) process.exit(stopping ? 0 : 1)
    })
    return { child, port, rev }
}
type Worker = ReturnType<typeof launch>
let stopping = false
let busy = false
let pending: Worker | undefined
let live: Worker = launch(existsSync(root + '/active') ? revision('active') : base, 8081, false)
report('live ' + live.rev)

async function healthy(port: number, rev: string) {
    try {
        const response = await fetch('http://127.0.0.1:' + port + '/health', { signal: AbortSignal.timeout(1000) })
        const data = await response.json() as { ok?: boolean, release?: string }
        return response.ok && data.ok && data.release === rev
    } catch { return false }
}
function route(port: number) {
    const result = Bun.spawnSync(['varnishadm', 'backend.set_health', 'boot.default', port === 8081 ? 'healthy' : 'sick'])
    if (result.exitCode !== 0) throw new Error('Could not update Varnish backend')
}
async function replace() {
    if (busy || stopping) return
    busy = true
    const old = live
    try {
        const rev = revision('next')
        if (rev === live.rev) return
        report('starting ' + rev)
        const next = pending = launch(rev, old.port === 8081 ? 18081 : 8081, true)
        const until = Date.now() + 45000
        while (!await healthy(next.port, rev)) {
            if (stopping || next.child.exitCode !== null || Date.now() > until) throw new Error('Candidate startup failed')
            await Bun.sleep(35)
        }
        report('ready ' + rev)
        // The host checks for VM disk copies again before approving cutover.
        while (!existsSync(root + '/approve') || revision('approve') !== rev) {
            if (stopping || Date.now() > until) throw new Error('No cutover approval')
            await Bun.sleep(20)
        }
        route(next.port)
        if (!await healthy(8080, rev)) throw new Error('Proxy check failed')
        live = next
        pending = undefined
        old.child.kill('SIGTERM')
        const deadline = setTimeout(() => old.child.kill('SIGKILL'), 30000)
        await old.child.exited
        clearTimeout(deadline)
        next.child.kill('SIGUSR2')
    } catch (error) {
        console.error(error)
        if (live !== old) process.exit(1)
        route(old.port)
        pending?.child.kill('SIGTERM')
        pending = undefined
        report('failed ' + old.rev)
    } finally { busy = false }
}
process.on('SIGUSR1', () => void replace())
process.on('SIGTERM', () => {
    stopping = true
    pending?.child.kill('SIGTERM')
    live.child.kill('SIGTERM')
})

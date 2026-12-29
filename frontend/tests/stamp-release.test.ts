import { expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

test('release stamping preserves binary RSC framing and rejects short revisions', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stamp-release-'))
    try {
        const file = join(dir, 'page.rsc')
        const marker = 'hs_static_release_marker_000000000000000'
        const revision = 'a'.repeat(40)
        const frame = (id: string) => Buffer.concat([Buffer.from(id), Buffer.from([0, 255, 10]), Buffer.from(id)])
        writeFileSync(file, frame(marker))
        const run = (id: string) => spawnSync(process.execPath, [join(import.meta.dir, '../scripts/stamp-release.mjs'), file], {
            env: { ...process.env, NEXT_DEPLOYMENT_ID: id },
        })
        expect(run('short').status).not.toBe(0)
        expect(readFileSync(file)).toEqual(frame(marker))
        expect(run(revision).status).toBe(0)
        expect(readFileSync(file)).toEqual(frame(revision))
    } finally { rmSync(dir, { recursive: true, force: true }) }
})

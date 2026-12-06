import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { shopModelStudies } from '../src/app/studio/shopModelStudies.ts'

test('each building level points to its own GLB', () => {
    const seen = new Set()
    for (const building of ['townhouse', 'marketplace', 'firemites']) for (let level = 1; level <= 10; level++) {
        const model = shopModelStudies[`${building}-${level}`]
        assert.ok(model.triangles > 0)
        assert.ok(!seen.has(model.mesh))
        seen.add(model.mesh)
        const file = path.join(process.cwd(), 'public', 'buildings', model.mesh)
        assert.ok(existsSync(file))
        assert.equal(readFileSync(file).subarray(0, 4).toString(), 'glTF')
    }
})

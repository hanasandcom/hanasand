import { readFileSync, writeFileSync } from 'node:fs'

// RSC frames may contain byte counts and binary payloads. Only overwrite
// equal-width bytes in prerendered documents, never hashed client chunks.
const marker = Buffer.from('hs_static_release_marker_000000000000000')
const revision = process.env.NEXT_DEPLOYMENT_ID
if (!revision || !/^[a-f0-9]{40}$/i.test(revision)) throw new Error('Expected a full deployment commit')
for (const path of process.argv.slice(2)) {
    const data = readFileSync(path)
    let index = data.indexOf(marker)
    if (index < 0) continue
    do {
        data.write(revision, index, marker.length, 'ascii')
        index = data.indexOf(marker, index + marker.length)
    } while (index >= 0)
    writeFileSync(path, data)
}

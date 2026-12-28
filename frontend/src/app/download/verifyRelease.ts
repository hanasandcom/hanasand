import { createHash, createPublicKey, verify } from 'node:crypto'
import { roots, type Release } from './releaseFiles'

const raw = Buffer.from('l+ba7EYIMAFvh9OrOpmqjpdJtBfqcbtOktQ20ZdKg6s=', 'base64')
const key = createPublicKey({
    format: 'der', type: 'spki',
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]),
})

export function verifyRelease(text: string, installers: Buffer[]): Release {
    const match = /,"signature":"([A-Za-z0-9+/]{86}==)"}\n?$/.exec(text)
    if (!match) throw Error('A signed CLI release is required.')
    const payload = 'Hanasand CLI release v1\n' + text.slice(0, match.index) + '}'
    if (!verify(null, Buffer.from(payload), key, Buffer.from(match[1], 'base64'))) throw Error('Invalid release signature.')
    const data = JSON.parse(text)
    for (const [i, file] of roots.entries()) {
        if (createHash('sha256').update(installers[i]).digest('hex') !== data.installers?.[file]) {
            throw Error('Unexpected ' + file)
        }
    }
    return data
}

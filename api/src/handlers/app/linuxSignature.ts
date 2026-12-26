import { createVerify } from 'node:crypto'
import { fileMetadata } from './updateFiles.ts'
import { readFile } from 'node:fs/promises'

// Pin the release key independently of the writable package directory.
// Source: desktop/scripts/hanasand-linux.pem.
const linuxKey = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE0KLTsHoPo9Sy2i3q69NUI/ppt6Xh
kvRWCDa3FdZeYBajXZ3G7a45RxkZA2ozXu19BIE0brhdHTVLU8nNwBUUUg==
-----END PUBLIC KEY-----`

export async function verifiedLinuxPackage(filename: string) {
    const signature = await readFile(filename + '.sig')
    const verifier = createVerify('SHA256')
    const file = await fileMetadata(filename, chunk => verifier.update(chunk))
    if (!verifier.verify(linuxKey, signature)) throw new Error('Invalid Linux package signature')
    return { file, signature }
}

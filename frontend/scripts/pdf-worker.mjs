import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const resolve = createRequire(import.meta.url).resolve
mkdirSync('public', { recursive: true })
copyFileSync(resolve('pdfjs-dist/build/pdf.worker.min.mjs'), 'public/chat-pdf.worker.mjs')

import { readdirSync } from 'node:fs'
mkdirSync('public/chat-models', { recursive: true })
for (const pkg of ['assimpjs', 'occt-import-js']) {
    const dir = 'node_modules/' + pkg + '/dist/'
    for (const file of readdirSync(dir)) {
        if ([pkg + '.js', pkg + '.wasm'].includes(file) || file.startsWith('license.'))
            copyFileSync(dir + file, 'public/chat-models/' + file)
    }
}

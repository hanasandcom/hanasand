import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const resolve = createRequire(import.meta.url).resolve
mkdirSync('public', { recursive: true })
copyFileSync(resolve('pdfjs-dist/build/pdf.worker.min.mjs'), 'public/chat-pdf.worker.mjs')

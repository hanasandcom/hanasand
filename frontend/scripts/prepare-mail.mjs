// Only run on the disposable Docker build copy. Apply the same source transform
// as local Next without relying on Turbopack loading an absolute path in Bun.
import fs from 'node:fs'
import path from 'node:path'
import transform from './mail-source-loader.cjs'
if (process.env.HANASAND_REPO_ROOT !== '/workspace') throw Error('Expected the isolated bundle stage')
const root = path.join(import.meta.dirname, '../packages/hanasand/src/mail')
for (const file of fs.readdirSync(root, { recursive: true })) {
    if (!/\.tsx?$/.test(file)) continue
    const target = path.join(root, file)
    const source = fs.readFileSync(target, 'utf8')
    const result = transform(source)
    if (result !== source) fs.writeFileSync(target, result)
}

// Only run on the disposable Docker build copy. Apply the same source transform
// as local Next without relying on Turbopack loading an absolute path in Bun.
const fs = require('node:fs')
const path = require('node:path')
const transform = require('./mail-source-loader.cjs')
if (process.env.HANASAND_REPO_ROOT !== '/workspace') throw Error('Expected the isolated bundle stage')
const root = path.join(__dirname, '../packages/hanasand/src/mail')
for (const file of fs.readdirSync(root, { recursive: true })) {
    if (!/\.tsx?$/.test(file)) continue
    const target = path.join(root, file)
    const source = fs.readFileSync(target, 'utf8')
    const result = transform(source)
    if (result !== source) fs.writeFileSync(target, result)
}

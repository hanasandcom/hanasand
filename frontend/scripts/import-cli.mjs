// Run once per environment with the old public directory mounted read-only.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'

const root = '/var/lib/hanasand-cli'
const source = '/archive'
const dir = join(source, 'cli-releases')
const latest = JSON.parse(readFileSync(join(dir, 'latest.json')))
const targets = Object.keys(latest.assets)
if (targets.length !== 6 || targets.some(name => !/^hanasand-(linux|darwin|windows)-(arm64|amd64)(\.exe)?$/.test(name))) throw Error('Unexpected targets')
const db = new Bun.SQL({ hostname: 'postgres', database: 'hanasand', username: 'web_downloads',
    password: process.env.WEB_STORAGE_PASSWORD, max: 1 })
const versions = path => readdirSync(path).filter(v => /^\d+\.\d+\.\d+$/.test(v))
const metadata = ['latest.json', 'install.sh', 'install.ps1', 'hanasand-cli.tar.gz']
let checked = 0
async function insert(tx, version, name, path) {
    const bytes = readFileSync(path)
    const hash = createHash('sha256').update(bytes).digest('hex')
    if (version === latest.version && targets.includes(name) && hash !== latest.assets[name].sha256) throw Error(path)
    await tx`INSERT INTO web_assets.cli VALUES(${version},${name},${bytes}) ON CONFLICT DO NOTHING`
    const [row] = await tx`SELECT encode(sha256(data),'hex') AS hash FROM web_assets.cli WHERE version=${version} AND name=${name}`
    if (row.hash !== hash) throw Error('Conflicting release ' + path)
    checked++
}
try {
    for (const version of versions(dir)) await db.begin(async tx => {
        for (const name of targets) await insert(tx, version, name, join(dir, version, name))
    })
    for (const version of versions(root)) await db.begin(async tx => {
        for (const name of [...metadata, ...targets]) await insert(tx, version, name, join(root, version, name))
    })
    await db.begin(async tx => {
        for (const name of metadata) await insert(tx, latest.version, name, join(name === 'latest.json' ? dir : source, name))
    })
    console.log({ checked, latest: latest.version })
} finally { await db.close() }

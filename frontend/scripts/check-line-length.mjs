import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repositoryRoot = path.resolve(frontendRoot, '..')
const limit = 140
if (!existsSync(path.join(repositoryRoot, '.git'))) {
    console.log('Line-length check skipped: release archive has no Git metadata for changed-file selection.')
    process.exit(0)
}
const sourceExtensions = new Set([
    '.ts',
    '.tsx',
    '.js',
    '.jsx',
    '.mjs',
    '.cjs',
    '.py',
    '.css',
    '.scss',
    '.sql',
])
const files = new Set([
    ...gitNames(['diff', '--name-only', 'HEAD', '--']),
    ...gitNames(['ls-files', '--others', '--exclude-standard']),
])

if (!files.size) {
    for (const file of gitNames(['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD']))
        files.add(file)
}

const violations = []
for (const file of files) {
    if (!sourceExtensions.has(path.extname(file))) continue
    let lines
    try {
        lines = readFileSync(path.join(repositoryRoot, file), 'utf8').split(/\r?\n/)
    } catch {
        continue
    }
    lines.forEach((line, index) => {
        if (line.length > limit) violations.push(`${file}:${index + 1} (${line.length} characters)`)
    })
}

if (violations.length) {
    console.error(`Source lines must be ${limit} characters or fewer:`)
    for (const violation of violations) console.error(`  ${violation}`)
    process.exitCode = 1
} else {
    console.log(`Line length passed for ${files.size} changed files (maximum ${limit}).`)
}

function gitNames(args) {
    return execFileSync('git', args, { cwd: repositoryRoot, encoding: 'utf8' })
        .split(/\r?\n/)
        .filter(Boolean)
}

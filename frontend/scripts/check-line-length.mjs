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
const changedLines = new Map()
const diff = execFileSync('git', ['diff', '--unified=0', 'HEAD', '--'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
})
let currentFile = null
let nextLine = 0
for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6)
        if (!changedLines.has(currentFile)) changedLines.set(currentFile, new Set())
        continue
    }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/)
    if (hunk) {
        nextLine = Number(hunk[1])
        continue
    }
    if (line.startsWith('+') && !line.startsWith('+++') && currentFile) {
        changedLines.get(currentFile).add(nextLine++)
    } else if (line.startsWith(' ') && currentFile) {
        nextLine++
    }
}

for (const file of gitNames(['ls-files', '--others', '--exclude-standard'])) {
    if (!changedLines.has(file)) changedLines.set(file, new Set())
    try {
        const lines = readFileSync(path.join(repositoryRoot, file), 'utf8').split(/\r?\n/)
        changedLines.set(file, new Set(lines.map((_, index) => index + 1)))
    } catch {
        // Ignore paths that are no longer present.
    }
}

const violations = []
for (const [file, lineNumbers] of changedLines) {
    if (!sourceExtensions.has(path.extname(file))) continue
    // Tests often contain long JSON fixtures and assertions; keep this guard focused on shipped source.
    if (file.split(path.sep).includes('tests')) continue
    let lines
    try {
        lines = readFileSync(path.join(repositoryRoot, file), 'utf8').split(/\r?\n/)
    } catch {
        continue
    }
    for (const lineNumber of lineNumbers) {
        const line = lines[lineNumber - 1] ?? ''
        if (line.length > limit) violations.push(`${file}:${lineNumber} (${line.length} characters)`)
    }
}

if (violations.length) {
    console.error(`Source lines must be ${limit} characters or fewer:`)
    for (const violation of violations) console.error(`  ${violation}`)
    process.exitCode = 1
} else {
    console.log(`Line length passed for ${changedLines.size} changed files (maximum ${limit}).`)
}

function gitNames(args) {
    return execFileSync('git', args, { cwd: repositoryRoot, encoding: 'utf8' })
        .split(/\r?\n/)
        .filter(Boolean)
}

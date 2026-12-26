import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import config from 'utilbee/eslint'

export default [
    ...config,
    {
        // Invalidate cached results when plugin or parser dependencies change.
        settings: {
            dependencyHash: createHash('sha256').update(readFileSync(new URL('./bun.lock', import.meta.url))).digest('hex'),
        },
        rules: {
            'no-undef': 'off',
            '@stylistic/max-len': 'off',
        },
    },
]

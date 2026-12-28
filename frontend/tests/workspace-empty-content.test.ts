import { expect, test } from 'bun:test'
import { missingWorkspaceContent } from '../src/components/ai/workbench/missingWorkspaceContent'

test('hydration stops for empty roots and files until invalidated', () => {
    for (const key of ['root', 'root:empty.txt', 'constructor']) {
        const cache: Record<string, string> = {}
        expect(missingWorkspaceContent(cache, key)).toBe(true)
        cache[key] = ''
        expect(missingWorkspaceContent(cache, key)).toBe(false)
        delete cache[key]
        expect(missingWorkspaceContent(cache, key)).toBe(true)
    }
})

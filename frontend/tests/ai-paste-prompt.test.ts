import { expect, test } from 'bun:test'
import { pastedRequest, promptFile } from '../src/components/ai/chat/pastePrompt'

test('paste threshold counts UTF-8 bytes and consecutive files keep their contents', async () => {
    expect(promptFile('ø'.repeat(8192), [])).toBeNull()
    const files: File[] = []
    for (const n of [1, 2, 3]) {
        const text = 'x'.repeat(16383) + '✨\n' + n
        const file = promptFile(text, files)!
        expect(file.name).toBe(n === 1 ? 'prompt.txt' : 'prompt' + n + '.txt')
        expect(await file.text()).toBe(text)
        files.push(file)
    }
    const { parts } = pastedRequest('', files)
    expect(parts.every(part => new Blob([part.text]).size <= 16384)).toBe(true)
    expect(parts.map(part => part.text).join('')).toEndWith('✨\n3')
    expect(pastedRequest('Compare these', files).files).toEqual(files)
})

test('ordinary uploads keep their reference status and cannot collide with pasted names', () => {
    const upload = new File(['reference'], 'PROMPT.txt')
    const paste = promptFile('a'.repeat(20000), [upload])!
    expect(paste.name).toBe('prompt2.txt')
    expect(pastedRequest('', [upload, paste]).files).toEqual([upload])
})

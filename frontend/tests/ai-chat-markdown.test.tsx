import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { highlightMarkdownCode } from '../src/components/ai/chat/chatMarkdown'

test('user prompts and assistant replies share safe quote, inline code, and fenced code rendering', async () => {
    const transcript = await readFile(new URL('../src/components/ai/chat/chatTranscript.tsx', import.meta.url), 'utf8')
    const markdown = await readFile(new URL('../src/components/ai/chat/chatMarkdown.tsx', import.meta.url), 'utf8')
    expect(transcript.match(/<MarkdownBlock content=\{message\.content\}/g)).toHaveLength(2)
    expect(markdown).toContain('skipHtml')
    expect(markdown).toContain('[&_blockquote]:border-l-2')
    expect(markdown).toContain('highlight.js')
    expect(highlightMarkdownCode('const answer = 42', 'javascript')).toContain('hljs-keyword')
    expect(highlightMarkdownCode('<img src=x onerror=alert(1)>', 'html')).not.toContain('<img')
})

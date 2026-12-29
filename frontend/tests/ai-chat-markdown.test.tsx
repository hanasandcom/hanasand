import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { renderToStaticMarkup } from 'react-dom/server'
import { highlightMarkdownCode, MarkdownBlock } from '../src/components/ai/chat/chatMarkdown'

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

test('numeric replies stay readable without changing numbered lists', () => {
    expect(renderToStaticMarkup(<MarkdownBlock content='16.' />)).toContain('>16.</div>')
    expect(renderToStaticMarkup(<MarkdownBlock content='1. First' />)).toContain('<li>First</li>')
})

test('only assistant prose changes sentence breaks', () => {
    const content = 'Online — it works. `a — b`'
    expect(renderToStaticMarkup(<MarkdownBlock assistant content={content} />)).toContain('Online. It works.')
    expect(renderToStaticMarkup(<MarkdownBlock assistant content={content} />)).toContain('a — b')
    expect(renderToStaticMarkup(<MarkdownBlock content={content} />)).toContain('Online — it works.')
})

test('cards render only for structured assistant replies and keep unsafe URLs inert',()=>{
    const show=(content: string,assistant=true)=>renderToStaticMarkup(<MarkdownBlock assistant={assistant} content={content}/>)
    const text='**Oslo**\n\nRain\n\n- **Temperature:** 6°C\n- **Humidity:** 78%\n- **Source:** https://wttr.in/Oslo'
    expect(show(text)).toContain('lucide-cloud-rain')
    expect(show(text,false)).not.toContain('lucide-cloud-rain')
    expect(show('**Venue**\n\nOpening soon\n\n- **Website:** javascript:alert(1)')).not.toContain('href=')
    expect(show('**Venue**\n\nOpen\n\n- **Email:** hi@example.org\n- **Location:** Oslo')).toContain('mailto:hi@example.org')
})

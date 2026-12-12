import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'

test('both providers use the same composer, attachment state, validation, and message renderer', async () => {
    const page = await readFile(new URL('../src/app/ai/pageClient.tsx', import.meta.url), 'utf8')
    const pane = await readFile(new URL('../src/components/ai/chatPane.tsx', import.meta.url), 'utf8')
    const transcript = await readFile(new URL('../src/components/ai/chat/chatTranscript.tsx', import.meta.url), 'utf8')
    const prompt = await readFile(new URL('../src/components/ai/workbench/usePromptPortal.ts', import.meta.url), 'utf8')
    const server = await readFile(new URL('../src/app/api/prompt/route.ts', import.meta.url), 'utf8')
    const images = await readFile(new URL('../src/components/ai/workbench/imageAttachments.ts', import.meta.url), 'utf8')
    expect(page).not.toContain('hanasandFiles')
    expect(page).toContain('promptFiles={portal.files}')
    expect(page).toContain('onPromptFilesChange={portal.setFiles}')
    expect(page).toContain('ai.sendPrompt(visibleConversation?.messages, portal.files')
    expect(page).toContain('portal.submit(ai.composer.trim())')
    expect(pane).toContain('<ChatComposer')
    expect(transcript.match(/<MarkdownBlock content=\{message\.content\}/g)).toHaveLength(2)
    expect(prompt).toContain('validatePromptImages(files || [])')
    expect(server).toContain('validatePromptImages(uploadedFiles)')
    expect(images).toContain('MAX_PROMPT_IMAGE_COUNT = 100')
})

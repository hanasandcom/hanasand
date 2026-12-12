import { expect, test } from 'bun:test'
import { buildPromptMessages } from '../src/components/ai/workbench/promptMessageBuilder'
import { encodePromptImages } from '../src/components/ai/workbench/imageAttachments'

test('prompt carries verified account context and image blocks to the model request', () => {
    const messages = buildPromptMessages({
        conversation: {
            id: 'conversation-1', title: 'Chat', preferredModel: null, modelStrategy: 'auto', messages: [], updatedAt: '',
        } as AIConversation,
        contextMessages: [],
        isDraft: true,
        prompt: 'What is in this picture?',
        workspaceContext: null,
        currentPage: null,
        activeModel: 'vision-model',
        conversations: [],
        accountContext: {
            identity: { id: 'server-user', name: 'Ari', username: 'ari' },
            organizations: [{ id: 'org-1', name: 'Hanasand', role: 'editor' }],
        },
        deviceContext: { browser: 'Firefox', operatingSystem: 'Linux', operatingSystemVersion: null, screen: '1440 × 900 CSS px', sessionDuration: '12m' },
        imageDataUrls: ['data:image/png;base64,aGVsbG8='],
    })
    expect(messages[0]?.content).toContain('Name: Ari')
    expect(messages[0]?.content).toContain('Hanasand (editor)')
    expect(messages[0]?.content).toContain('Operating system version: not exposed by this browser')
    expect(messages[1]?.content).toEqual([
        { type: 'text', text: 'What is in this picture?' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,aGVsbG8=' } },
    ])
})

test('logged-out prompts do not claim verified account identity', () => {
    const messages = buildPromptMessages({
        conversation: { id: 'guest', title: 'Chat', preferredModel: null, modelStrategy: 'auto', messages: [], updatedAt: '' } as AIConversation,
        contextMessages: [], isDraft: true, prompt: 'Who am I?', workspaceContext: null, currentPage: null,
        activeModel: 'model', conversations: [], accountContext: null, deviceContext: null,
    })
    expect(messages[0]?.content).toContain('Account context: logged out or unavailable')
    expect(messages[0]?.content).not.toContain('Name: Ari')
})

test('selected image bytes become a multimodal-ready data URL', async () => {
    const image = new File([new Uint8Array([137, 80, 78, 71])], 'sample.png', { type: 'image/png' })
    expect(await encodePromptImages([image])).toEqual(['data:image/png;base64,iVBORw=='])
    const unsupported = new File(['text'], 'note.txt', { type: 'text/plain' })
    await expect(encodePromptImages([unsupported])).rejects.toThrow('Use JPEG, PNG, WebP, or GIF images.')
})

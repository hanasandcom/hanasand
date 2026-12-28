import { buildWorkspaceContext } from '../src/components/ai/workbench/workspaceContext'
import { expect, test } from 'bun:test'
import { buildPromptMessages } from '../src/components/ai/workbench/promptMessageBuilder'
import { encodePromptImages, MAX_PROMPT_IMAGE_COUNT, validatePromptImages } from '../src/components/ai/workbench/imageAttachments'

test('prompt carries verified account context and image blocks to the model request', () => {
    const messages = buildPromptMessages({
        coreMemory: [],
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
        coreMemory: [],
        conversation: { id: 'guest', title: 'Chat', preferredModel: null, modelStrategy: 'auto', messages: [], updatedAt: '' } as AIConversation,
        contextMessages: [], isDraft: true, prompt: 'Who am I?', workspaceContext: null, currentPage: null,
        activeModel: 'model', conversations: [], accountContext: null, deviceContext: null,
    })
    expect(messages[0]?.content).toContain('Hanasand session: signed out')
    expect(messages[0]?.content).toContain('Verified account identity is unavailable')
    expect(messages[0]?.content).not.toContain('Name: Ari')
})

test('other-chat context includes only chats owned by the server-verified account', () => {
    const messages = buildPromptMessages({
        coreMemory: [],
        conversation: {
            id: 'active', ownerId: 'server-user', title: 'Current', preferredModel: null,
            modelStrategy: 'auto', messages: [], updatedAt: '',
        } as AIConversation,
        contextMessages: [], isDraft: true, prompt: 'What did I ask about in other chats?',
        workspaceContext: null, currentPage: null, activeModel: 'model',
        conversations: [
            {
                id: 'owned', ownerId: 'server-user', title: 'Owned chat', preferredModel: null,
                activeModel: null, modelStrategy: 'auto', workspaceId: null, workspaceKind: null,
                shareIds: [], workspaceMeta: {}, messages: [{
                    id: 'owned-message', role: 'user', content: 'Asked about deployment', createdAt: '',
                }], collaboration: {} as AIConversationCollaboration, metrics: {} as GPT_ModelMetrics,
                createdAt: '', updatedAt: '',
            },
            {
                id: 'shared', ownerId: 'another-user', title: 'Private shared chat', preferredModel: null,
                activeModel: null, modelStrategy: 'auto', workspaceId: null, workspaceKind: null,
                shareIds: [], workspaceMeta: {}, messages: [{
                    id: 'shared-message', role: 'user', content: 'Shared private content', createdAt: '',
                }], collaboration: {} as AIConversationCollaboration, metrics: {} as GPT_ModelMetrics,
                createdAt: '', updatedAt: '',
            },
        ],
        accountContext: {
            identity: { id: 'server-user', name: null, username: 'ari' }, organizations: [],
        },
        deviceContext: null,
    })

    expect(messages[0]?.content).toContain('list_my_chats')
    expect(messages[0]?.content).toContain('read_my_chat')
    expect(messages[0]?.content).toContain('Asked about deployment')
    expect(messages[0]?.content).not.toContain('Private shared chat')
    expect(messages[0]?.content).not.toContain('Shared private content')
})

test('selected image bytes become a multimodal-ready data URL', async () => {
    const image = new File([new Uint8Array([137, 80, 78, 71])], 'sample.png', { type: 'image/png' })
    expect(await encodePromptImages([image])).toEqual(['data:image/png;base64,iVBORw=='])
    const unsupported = new File(['text'], 'note.txt', { type: 'text/plain' })
    await expect(encodePromptImages([unsupported])).rejects.toThrow('Use JPEG, PNG, WebP, or GIF images.')
})

test('shared image validation accepts 25 raster images and rejects 26', () => {
    const images = Array.from({ length: 25 }, (_, index) => new File([new Uint8Array([index])], `${index}.png`, { type: 'image/png' }))
    expect(MAX_PROMPT_IMAGE_COUNT).toBe(25)
    expect(validatePromptImages(images)).toHaveLength(25)
    expect(() => validatePromptImages([...images, images[0]!])).toThrow('Attach up to 25 images per message.')
})

test('multiple selected images reach one multimodal prompt in picker order', async () => {
    const images = [
        new File([new Uint8Array([1])], 'first.png', { type: 'image/png' }),
        new File([new Uint8Array([2])], 'second.webp', { type: 'image/webp' }),
    ]
    const imageDataUrls = await encodePromptImages(images)
    const messages = buildPromptMessages({
        coreMemory: [],
        conversation: {
            id: 'c', title: 'Chat', preferredModel: null, modelStrategy: 'auto', messages: [], updatedAt: '',
        } as AIConversation,
        contextMessages: [], isDraft: true, prompt: 'Compare these.', workspaceContext: null, currentPage: null,
        activeModel: 'vision-model', conversations: [], accountContext: null, deviceContext: null, imageDataUrls,
    })
    expect(messages[1]?.content).toEqual([
        { type: 'text', text: 'Compare these.' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,AQ==' } },
        { type: 'image_url', image_url: { url: 'data:image/webp;base64,Ag==' } },
    ])
})

import { applyImageEvent, withImageSlots } from '../src/components/ai/workbench/imageSlots'

test('live slots stay out of prompt context and clear on cancellation or handoff', () => {
    const conversation = { id: 'c', messages: [] } as unknown as AIConversation
    const start = { type: 'image_slots', conversationId: 'c', messageId: 'm', count: 3 }
    const slots = applyImageEvent([], start, 0)
    expect(slots[0]?.expires).toBe(120000)
    expect(applyImageEvent([], { ...start, count: 26 })).toEqual([])
    const file = { id: 'private', name: 'photo.png', type: 'image/png' }
    const ready = { ...start, type: 'image_ready', file, index: 1 }
    expect(applyImageEvent(slots, { ...ready, conversationId: 'other' })).toBe(slots)
    const updated = applyImageEvent(slots, ready)
    expect(withImageSlots(conversation, updated)?.messages[0]?.metadata?.files).toEqual([{ uploading: true }, file, { uploading: true }])
    expect(conversation.messages).toEqual([])
    expect(applyImageEvent(updated, { ...start, count: 0 })).toEqual([])
    const userMessage = { id: 'm', content: '', createdAt: '' }
    expect(applyImageEvent(updated, { type: 'prompt_started', conversationId: 'c', userMessage })).toEqual([])
})

import { mapImages } from '../src/components/ai/workbench/imagePreview'

test('previews are private display data, indexed independently of upload order', () => {
    const conversation = { id: 'c', messages: [] } as unknown as AIConversation
    const start = { type: 'image_slots', conversationId: 'c', messageId: 'm', count: 3 }
    const slots = applyImageEvent([], start)
    const preview = 'data:image/jpeg;base64,/9j/AA=='
    const event = { ...start, type: 'image_preview', index: 2, preview }
    for (const bad of [{ index: 3 }, { messageId: 'x' }, { preview: 'https://evil.invalid' }, { preview: preview + 'x'.repeat(12288) }]) {
        expect(applyImageEvent(slots, { ...event, ...bad })).toBe(slots)
    }
    const visible = applyImageEvent(slots, event)
    const file = { id: 'f', name: 'third.png', type: 'image/png' }
    const ready = applyImageEvent(visible, { ...event, type: 'image_ready', file })
    expect(withImageSlots(conversation, ready)?.messages[0]?.metadata?.files).toEqual([
        { uploading: true }, { uploading: true }, { ...file, preview },
    ])
    expect(conversation.messages).toEqual([])
})

test('25 uploads run concurrently in bounded batches and retain picker order', async () => {
    let active = 0
    let peak = 0
    const files = Array.from({ length: 25 }, (_, i) => new File(['image'], String(i)))
    const result = await mapImages(files, async (file, index) => {
        peak = Math.max(peak, ++active)
        await new Promise(resolve => setTimeout(resolve, index % 3))
        active--
        return file.name
    })
    expect(peak).toBe(4)
    expect(result).toEqual(files.map(file => file.name))
})

test('each new turn carries the conversation and memory without old tool output or attached code', () => {
    const transcript = Array.from({ length: 42 }, (_, index) => ({
        role: index % 2 ? 'assistant' as const : 'user' as const, content: 'verbatim ' + index,
    }))
    const messages = [...transcript,
        { role: 'tool', content: 'private terminal output'.repeat(500) },
        { role: 'assistant', content: 'partial', pending: true },
        { role: 'assistant', content: 'transport error', error: true },
        { role: 'assistant', content: 'queued', metadata: { promptPortalStatus: 'queued' } },
    ] as AIConversationMessage[]
    const conversation = { id: 'chat', messages, shareIds: ['share'], workspaceKind: 'repo',
        workspaceId: 'repo', modelStrategy: 'auto' } as AIConversation
    const workspaceContext = buildWorkspaceContext(conversation, [{ id: 'repo', branch: 'main',
        fullName: 'sample/repo', files: [{ path: 'test.ts', content: 'sensitive source'.repeat(800) }] } as AIImportedRepo])
    for (const isDraft of [true, false]) {
        const request = buildPromptMessages({ conversation, contextMessages: isDraft ? [] : messages,
            isDraft, prompt: 'continue', workspaceContext, activeModel: 'hanasand', conversations: [],
            deviceContext: null, currentPage: null, accountContext: null, coreMemory: [{ id: 'm', content: 'Use metric units' }] })
        expect(request.slice(1)).toEqual([...transcript, { role: 'user', content: 'continue' }])
        expect(request[0]?.content).toContain('Use metric units')
        expect(request[0]?.content).toContain('test.ts')
        expect(JSON.stringify(request)).not.toContain('sensitive source')
    }
    expect(messages[42]?.content).toContain('private terminal output')
})

import { chatHistory } from '../src/components/ai/workbench/promptMessageBuilder'
test('preserves worker records even when a prior assistant denied delegation', () => {
    const toolActivities = [1,2,3].flatMap(i=>[
        {id:'agent-'+i+'-start-1', label:'Write', reply:'draft'},
        {id:'agent-'+i+'-end-2', label:'Write', reply:'story '+i},
    ])
    const rows = chatHistory([{role:'assistant',content:'Zero.',metadata:{toolActivities}} as AIConversationMessage], 'How many?')
    const records = JSON.parse(rows[0].content.split('[Agent run] ')[1])
    expect(records.map((row: {reply: string})=>row.reply)).toEqual(['story 1','story 2','story 3'])
})

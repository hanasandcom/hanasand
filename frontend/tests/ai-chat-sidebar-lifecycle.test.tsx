import { applyConversationUpdate, conversationPatch } from '../src/components/ai/workbench/conversationUpdate'
import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ConversationList, groupConversations } from '../src/components/ai/chat/chatConversationList'
import { toConversationPayload } from '../src/components/ai/workbench/conversationModel'
import { branchConversation } from '../src/components/ai/workbench/branchConversation'
import { asFetch } from './helpers/fetch'

const conversation = (id: string, title: string, workspaceMeta: Record<string, unknown> = {}) => ({
    id,
    ownerId: 'owner',
    title,
    preferredModel: null,
    activeModel: null,
    modelStrategy: 'auto' as const,
    workspaceId: 'repo-1',
    workspaceKind: 'repo' as const,
    shareIds: [],
    workspaceMeta,
    messages: [],
    collaboration: { role: 'owner' as const, canInvite: true, seatLimit: 5, seatCount: 0, remainingSeats: 5, collaborators: [] },
    metrics: {} as GPT_ModelMetrics,
    archivedAt: null,
    createdAt: '2026-10-24T00:00:00.000Z',
    updatedAt: '2026-10-24T00:00:00.000Z',
}) as AIConversation

test('chat rows keep pin and archive as the only inline lifecycle controls', () => {
    const item = conversation('chat-1', 'A long conversation title that must be truncated', { repositoryId: 'repo-1' })
    const html = renderToStaticMarkup(createElement(ConversationList, {
        conversations: [item],
        allConversations: [item],
        repositories: [{ id: 'repo-1', name: 'ai', fullName: 'hanasandcom/ai', branch: 'feature/sidebar' } as AIImportedRepo],
        activeConversationId: item.id,
        onArchiveConversation: () => {},
        onDeleteConversation: () => {},
        onRenameConversation: () => {},
        onSelectConversation: () => {},
        onPatchConversation: () => {},
        onBranchConversation: () => {},
        setStatusNotice: () => {},
    }))

    expect(html).toContain('truncate')
    expect(html).toContain('aria-label="Select chats"')
    expect(html).toContain('data-chat-id="chat-1"')
    expect(html).toContain('group-hover:pr-[3.75rem]')
    expect(html).toContain('absolute right-2 top-1/2')
    expect(html).toContain('Pin A long conversation title that must be truncated')
    expect(html).toContain('Archive A long conversation title that must be truncated')
    expect(html).toContain('press Shift+F10 for chat actions')
    expect(html).not.toContain('aria-label="Rename A long conversation')
    expect(html).not.toContain('aria-label="Delete A long conversation')
})

test('pinning and project/section assignment create stable sidebar groups', () => {
    const first = conversation('chat-1', 'First')
    const second = conversation('chat-2', 'Second', { sidebarProject: 'Website', sidebarSection: 'Polish' })
    const third = conversation('chat-3', 'Third', { sidebarPinnedAt: '2026-10-24T00:00:00.000Z' })

    expect(groupConversations([first, second, third])).toEqual([
        { key: 'group:pinned', label: 'Pinned', conversations: [third] },
        { key: 'group:chats', label: '', conversations: [first] },
        { key: 'group:Website / Polish', label: 'Website / Polish', conversations: [second] },
    ])
    expect(toConversationPayload(second).workspaceMeta).toEqual({ sidebarProject: 'Website', sidebarSection: 'Polish' })
})

test('branch creates a new chat, copies its completed history, and retains repository context', async () => {
    const originalFetch = globalThis.fetch
    const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
    Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: { cookie: 'id=owner; access_token=token' },
    })
    const requests: Array<{ url: string, method: string, body?: Record<string, unknown> }> = []
    globalThis.fetch = asFetch((async (input, init) => {
        requests.push({
            url: String(input),
            method: init?.method || 'GET',
            body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
        })
        return new Response(null, { status: 200 })
    }))

    try {
        const source = {
            ...conversation('chat-source', 'Source chat', { repositoryId: 'repo-1', selectedFilePath: 'src/app.ts' }),
            messages: [
                { id: 'message-1', role: 'user' as const, content: 'Review this', createdAt: '2026-10-24T00:00:00.000Z' },
                { id: 'pending', role: 'assistant' as const, content: 'Working…', pending: true, createdAt: '2026-10-24T00:01:00.000Z' },
            ],
        }
        const result = await branchConversation(source)
        const creation = requests[0]
        const copiedMessage = requests[1]

        expect(requests).toHaveLength(2)
        expect(creation.url).toBe('/api/backend/ai/conversations')
        expect(creation.method).toBe('POST')
        expect(creation.body?.title).toBe('Source chat (branch)')
        expect((creation.body?.workspaceMeta as Record<string, unknown>).branchedFromConversationId).toBe(source.id)
        expect(copiedMessage.url).toBe(`/api/backend/ai/conversations/${result.id}/messages`)
        expect(copiedMessage.method).toBe('PUT')
        expect(copiedMessage.body?.id).not.toBe('message-1')
        expect(result.messages.map((message) => message.content)).toEqual(['Review this'])
    } finally {
        globalThis.fetch = originalFetch
        if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
        else Reflect.deleteProperty(globalThis, 'document')
    }
})

test('authenticated history events update inactive chats without replacing messages or unrelated metadata', () => {
    const rows = [conversation('active', 'Current'), conversation('other', 'Original', { sidebarProject: 'App' })]
    const event = {
        type: 'conversation_updated', conversationId: 'other', title: 'Renamed', pinned: true, archived: false,
        updatedAt: '2026-11-02T00:00:00.000Z', sidebarPinnedAt: '2026-11-01T00:00:00.000Z', archivedAt: null,
    }
    const next = applyConversationUpdate(rows, event)
    expect(next[0]).toBe(rows[0])
    expect(next[1].messages).toBe(rows[1].messages)
    expect(next[1].title).toBe('Renamed')
    expect(next[1].workspaceMeta).toEqual({ sidebarProject: 'App', sidebarPinnedAt: event.sidebarPinnedAt })
    expect(groupConversations(next)[0].conversations).toEqual([next[1]])
    expect(applyConversationUpdate(next, event)).toBe(next)
    expect(applyConversationUpdate(next, { ...event, conversationId: 'absent' })).toBe(next)
    expect(applyConversationUpdate(next, { ...event, updatedAt: 'invalid' })).toBe(next)
    const later = '2026-12-02T00:00:00.000Z'
    const archived = applyConversationUpdate(next, { ...event, pinned: false, archived: true, archivedAt: later, updatedAt: later })
    expect(archived[1].archivedAt).toBe(later)
    expect(archived[1].workspaceMeta.sidebarPinnedAt).toBeNull()
    expect(applyConversationUpdate(archived, event)).toBe(archived)
    expect(applyConversationUpdate(archived, { ...event, updatedAt: '2026-12-03T00:00:00Z' })[1].archivedAt).toBeNull()
})

test('a rename sends no defaults that could clear a pin, archive or workspace', () => {
    expect(conversationPatch('one', { title: 'Renamed' })).toEqual({ id: 'one', title: 'Renamed' })
    expect(conversationPatch('one', { archivedAt: null })).toEqual({ id: 'one', archivedAt: null })
})

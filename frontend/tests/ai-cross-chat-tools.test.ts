import { afterEach, expect, mock, test } from 'bun:test'

const requests: string[] = []
let responseBody: Record<string, unknown> = {}
let responseStatus = 200

mock.module('@/utils/ai/client', () => ({
    aiClientRequest: async (path: string) => {
        requests.push(path)
        return new Response(JSON.stringify(responseBody), { status: responseStatus })
    },
}))

const { runNetworkTool } = await import('../src/components/ai/workbench/networkToolActions')
const { resolveAssistantToolCalls } = await import('../src/components/ai/workbench/toolTags')

afterEach(() => {
    requests.length = 0
    responseBody = {}
    responseStatus = 200
})

test('both model responses use the shared list/search/read chat tool adapter', async () => {
    const conversation = { messages: [], workspaceId: null, shareIds: [] } as AIConversation
    const calls = resolveAssistantToolCalls([
        '<hanasand-tool>{"action":"list_my_chats","limit":15}</hanasand-tool>',
        '<hanasand-tool>{"action":"search_my_chats","query":"release"}</hanasand-tool>',
        '<hanasand-tool>{"action":"read_my_chat","conversationId":"chat/one"}</hanasand-tool>',
    ].join('\n'), conversation)

    responseBody = { conversations: [{ id: 'owned-id', title: 'Release notes', excerpt: 'Asked about a release.' }] }
    const listResult = await runNetworkTool(calls[0]!)
    const searchResult = await runNetworkTool(calls[1]!)
    responseBody = {
        conversation: { id: 'chat/one', title: 'Release', updatedAt: '2026-12-01' },
        messages: [{ role: 'user', content: 'What changed?' }],
    }
    const readResult = await runNetworkTool(calls[2]!)

    expect(requests).toEqual([
        '/ai/conversations/search?limit=10',
        '/ai/conversations/search?limit=10&q=release',
        '/ai/conversations/chat%2Fone/context',
    ])
    expect(listResult?.message).toContain('Chat ID: owned-id')
    expect(searchResult?.message).toContain('Asked about a release.')
    expect(readResult?.message).toContain('User: What changed?')
    expect(requests.join(' ')).not.toContain('ownerId')
})

test('search requires a query and reading requires an explicit conversation ID', async () => {
    const search = await runNetworkTool({ action: 'search_my_chats' })
    const read = await runNetworkTool({ action: 'read_my_chat' })

    expect(search?.ok).toBe(false)
    expect(read?.ok).toBe(false)
    expect(requests).toHaveLength(0)
})

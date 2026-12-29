import { expect, test } from 'bun:test'
import { preparePromptMessages } from '../../src/components/ai/workbench/preparePromptMessages'
import { starterRequest } from '../../src/components/ai/workbench/starterRequest'

test('empty signed-in starter requests still require a model decision', async () => {
    const prompt = 'Please start a new project and show its shell.'
    const prepared = await preparePromptMessages({
        conversation: { messages: [], shareIds: [] } as unknown as AIConversation, contextMessages: [],
        isDraft: true, prompt, files: null, imageDataUrls: [], simple: true, importedRepos: [],
        isAuthenticated: true, hasCurrentSession: true, resolvedModel: 'test', clients: [], conversations: [],
    })
    expect(prepared.messages).toHaveLength(2)
    expect(prepared.messages[0].role).toBe('system')
    expect(prepared.messages[0].content).toContain('prebuilt starter')
    expect(prepared.messages[1]).toEqual({ role: 'user', content: prompt })
})

test('custom projects, questions and negations keep normal preparation', () => {
    for (const prompt of ['Create a project called Bay', 'How do I create a project?', 'Do not start a project',
        'Create a new project using my PDF', 'Create a project and run a migration']) {
        expect(starterRequest(prompt)).toBe(false)
    }
})

import { expect, test } from 'bun:test'
import { buildPromptMessages } from '../src/components/ai/workbench/promptMessageBuilder'
import { buildWorkspaceContext } from '../src/components/ai/workbench/workspaceContext'

test('a signed-in session can use inventory tools when identity context is unavailable', () => {
    const messages = buildPromptMessages({
        coreMemory: [],
        conversation: { id: 'chat', title: 'Chat', preferredModel: null, modelStrategy: 'auto', messages: [], updatedAt: '' } as AIConversation,
        contextMessages: [], isDraft: true, prompt: 'Which VMs can I access?', workspaceContext: null, currentPage: null,
        activeModel: 'model', conversations: [], accountContext: null, deviceContext: null,
        hasAuthenticatedSession: true,
    })
    expect(messages[0]?.content).toContain('Hanasand session: signed in')
    expect(messages[0]?.content).toContain('The account identity lookup can fail separately from the signed-in session.')
    expect(messages[0]?.content).toContain('"action":"list_my_vms"')
    expect(messages[0]?.content).not.toContain('Account context: logged out or unavailable')
})

test('loaded account repositories are available to answer repository inventory questions', () => {
    const context = buildWorkspaceContext({ shareIds: [] } as unknown as AIConversation, [
        { fullName: 'hanasandcom/hanasand' } as AIImportedRepo,
    ])
    expect(context).toContain('Repositories available in this account: hanasandcom/hanasand.')
})

import { previewTarget, openModelPreview } from '../chat/openModelPreview'
import { buildPromptMessages } from './promptMessageBuilder'
import { browserRequest, navigationContext } from './browserRequest'
import { buildWorkspaceContext } from './helpers'
import { starterRequest } from './starterRequest'
import { fetchPromptUserContext } from './promptUserContext'
import { getAiDeviceContext } from './browserSessionContext'
import { buildAttachmentContext } from './attachmentContext'

export async function preparePromptMessages(input: {
    conversation: AIConversation, contextMessages: AIConversationMessage[], isDraft: boolean, prompt: string,
    files: FileList | File[] | null, imageDataUrls: string[],
    uploadedFiles?: Array<{ id: string, name: string, type: string, size: number }>, agentThread?: string, simple: boolean,
    importedRepos: AIImportedRepo[], isAuthenticated: boolean, hasCurrentSession: boolean,
    resolvedModel: string, clients: GPT_Client[], conversations: AIConversation[],
}) {
    const { conversation, contextMessages, isDraft, prompt, files, imageDataUrls, uploadedFiles, agentThread,
        simple, importedRepos, isAuthenticated, hasCurrentSession, resolvedModel, clients, conversations } = input
    const target = previewTarget(prompt, files)
    if (target) void openModelPreview(target)
    const navigation = !target && simple && browserRequest(prompt, importedRepos)
    const workspaceContext = buildWorkspaceContext(conversation, isAuthenticated && hasCurrentSession ? importedRepos : [])
    const currentPage = typeof window === 'undefined' ? null : {
        hostname: window.location.hostname, url: `${window.location.origin}${window.location.pathname}`,
    }
    const [accountContext, coreMemory] = await fetchPromptUserContext(hasCurrentSession && !navigation && !agentThread, prompt)
    const deviceContext = agentThread ? null : await getAiDeviceContext()
    const model = clients.find(client => client.name === resolvedModel)
    const attachment = navigation ? { images: [], text: '', timings: { retrievalMs: 0, extractionMs: 0 } }
        : await buildAttachmentContext(conversation.messages, agentThread, files, imageDataUrls, prompt, uploadedFiles)
    const messages = navigation ? [
        { role: 'system' as const, content: navigationContext(navigation) }, { role: 'user' as const, content: prompt },
    ] : buildPromptMessages({
        conversation, contextMessages, isDraft, prompt: prompt + attachment.text, workspaceContext, currentPage,
        activeModel: model?.displayName || model?.modelId || resolvedModel, conversations,
        hasAuthenticatedSession: isAuthenticated && hasCurrentSession,
        accountContext, coreMemory, deviceContext, imageDataUrls: attachment.images,
    })
    if (target) {
        messages.unshift({ role: 'system', content: 'The client opened the uploaded 3D model in its interactive viewer. '
            + 'A viewer status event will be reported separately. Acknowledge that it is open, answer any remaining question, '
            + 'and do not call chart or scene generation tools.' })
    }
    if (simple && starterRequest(prompt)) messages.unshift({ role: 'system', content:
        'Use <hanasand-tool>{"action":"create_project"}</hanasand-tool> with no files for the prebuilt starter.' })
    return { messages, attachmentTimings: attachment.timings }
}

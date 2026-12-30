import { sandboxInstructions, sandboxTarget } from './sandboxRequest'
import { pastedRequest } from '../chat/pastePrompt'
import type { ReadingOptions } from './attachmentReaders'
import { previousAttachmentRecords, previousConversationFiles } from './previousAttachments'
import { previousPreviewTarget, previewTarget, openModelPreview } from '../chat/openModelPreview'
import { buildPromptMessages } from './promptMessageBuilder'
import { browserRequest, navigationContext } from './browserRequest'
import { buildWorkspaceContext } from './helpers'
import { starterRequest } from './starterRequest'
import { fetchPromptUserContext } from './promptUserContext'
import { getAiDeviceContext } from './browserSessionContext'
import { buildAttachmentContext } from './attachmentContext'
import { modelPreviewInstruction, viewerStatusOnly } from './modelPreviewInstruction'

export async function preparePromptMessages(input: {
    reading?: ReadingOptions
    conversation: AIConversation, contextMessages: AIConversationMessage[], isDraft: boolean, prompt: string,
    files: FileList | File[] | null, imageDataUrls: string[],
    uploadedFiles?: Array<{ id: string, name: string, type: string, size: number }>, agentThread?: string, simple: boolean,
    importedRepos: AIImportedRepo[], isAuthenticated: boolean, hasCurrentSession: boolean,
    resolvedModel: string, clients: GPT_Client[], conversations: AIConversation[],
}) {
    const { conversation, contextMessages, isDraft, prompt, files, imageDataUrls, uploadedFiles, agentThread,
        simple, importedRepos, isAuthenticated, hasCurrentSession, resolvedModel, clients, conversations } = input
    const sandbox = simple && sandboxTarget(prompt)
    if (sandbox) return {
        messages: [
            {role:'system' as const,content:sandboxInstructions(sandbox)},
            {role:'user' as const,content:prompt},
        ],
        attachmentTimings:{retrievalMs:0,extractionMs:0},
    }
    const starter = simple && starterRequest(prompt)
    const starterInstruction = 'Use <hanasand-tool>{"action":"create_project"}</hanasand-tool> with no files for the prebuilt starter.'
    // A new default project has no existing files or user-specific inputs.
    // Keep the server-side model decision and the authenticated VM request.
    if (starter && isAuthenticated && hasCurrentSession && !conversation.isGroup && !conversation.workspaceId
        && !conversation.messages.length && !contextMessages.length && !conversation.shareIds?.length
        && !agentThread && !files?.length && !uploadedFiles?.length && !imageDataUrls.length) {
        input.reading?.signal?.throwIfAborted()
        return { messages: [
            { role: 'system' as const, content: starterInstruction },
            { role: 'user' as const, content: prompt },
        ], attachmentTimings: { retrievalMs: 0, extractionMs: 0 } }
    }
    // Agent follow-ups receive a thread-specific history seeded with the parent
    // request's attachments. Use that history for retrieval so other agents' or
    // parent-only files cannot leak into this thread.
    const attachmentMessages = agentThread ? contextMessages : conversation.messages
    const retrievalStart = performance.now()
    const prior = !files?.length && previousPreviewTarget(prompt, previousAttachmentRecords(attachmentMessages, agentThread))
    const source = prior ? await previousConversationFiles(attachmentMessages, agentThread, '', input.reading?.signal)
        : Array.from(files || [])
    input.reading?.signal?.throwIfAborted()
    const target = prior ? source.find(file => (file as File & { attachmentId?: string }).attachmentId === prior.id)
        : previewTarget(prompt, files)
    // Start the viewer immediately, while the rest of prompt preparation runs.
    // The model must receive the viewer's observed result before it answers; otherwise
    // it can claim the preview failed even when the client rendered it successfully.
    const companions = source.filter(file => file !== target)
    const previewJob = target ? openModelPreview(target, companions) : null
    if (target && previewJob && viewerStatusOnly(prompt)) {
        const started = performance.now()
        const result = await previewJob
        return { messages: [
            { role: 'system' as const, content: modelPreviewInstruction(target.name, result) },
            { role: 'user' as const, content: prompt + '\n\nThe viewer already ran. Answer only from this observed result: ' + JSON.stringify(result) },
        ], attachmentTimings: { retrievalMs: started - retrievalStart, extractionMs: performance.now() - started } }
    }
    const navigation = !target && simple && browserRequest(prompt, importedRepos)
    const workspaceContext = buildWorkspaceContext(conversation, isAuthenticated && hasCurrentSession ? importedRepos : [])
    const currentPage = typeof window === 'undefined' ? null : {
        hostname: window.location.hostname, url: `${window.location.origin}${window.location.pathname}`,
    }
    const model = clients.find(client => client.name === resolvedModel)
    const pasted = pastedRequest(prompt, Array.from(files || []))
    const [[accountContext, coreMemory], deviceContext, attachment] = await Promise.all([
        fetchPromptUserContext(hasCurrentSession && !navigation && !agentThread, prompt),
        agentThread ? null : getAiDeviceContext(),
        navigation ? { images: [], text: '', timings: { retrievalMs: 0, extractionMs: 0 } }
            : buildAttachmentContext(attachmentMessages, agentThread, pasted.files, imageDataUrls, prompt, uploadedFiles, input.reading),
    ])
    const messages = navigation ? [
        { role: 'system' as const, content: navigationContext(navigation) }, { role: 'user' as const, content: prompt },
    ] : buildPromptMessages({
        conversation, contextMessages, isDraft, prompt: prompt + attachment.text, workspaceContext, currentPage,
        activeModel: model?.displayName || model?.modelId || resolvedModel, conversations,
        hasAuthenticatedSession: isAuthenticated && hasCurrentSession,
        accountContext, coreMemory, deviceContext, imageDataUrls: attachment.images,
    })
    if (pasted.parts.length) {
        const last = messages[messages.length - 1]
        const content = typeof last.content === 'string' ? (last.content ? [{ type: 'text' as const, text: last.content }] : []) : last.content
        last.content = [...pasted.parts, ...content]
    }
    if (target && previewJob) {
        const result = await previewJob
        messages.unshift({ role: 'system', content: modelPreviewInstruction(target.name, result) })
    }
    if (starter) messages.unshift({ role: 'system', content: starterInstruction })
    return { messages, attachmentTimings: attachment.timings }
}

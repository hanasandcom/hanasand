export type PromptPortalFile = {
    id: string
    name: string
    type: string
    size: number
    path: string
}

export type PromptPortalContextMessage = {
    role: 'system' | 'user' | 'assistant'
    content: string
    modelName?: string
    files?: Array<{ itemId: string, fileId: string }>
}

export type PromptPortalItem = {
    id: string
    conversationId?: string
    threadId?: string
    context?: PromptPortalContextMessage[]
    prompt: string
    priority: 'now' | 'next'
    status: 'queued' | 'running' | 'done' | 'error'
    createdAt: string
    startedAt?: string
    completedAt?: string
    result?: string
    files: PromptPortalFile[]
}

export type PromptPortalState = {
    items: PromptPortalItem[]
}

export type PromptPortalPublicState = {
    items: PromptPortalItem[]
}

export type QueuedPrompt = {
    id: string
    answerId?: string
    prompt: string
    agentThread?: string
    files: File[]
}

export type QueuedPromptDisplay = {
    id: string
    prompt: string
    attachmentCount: number
}

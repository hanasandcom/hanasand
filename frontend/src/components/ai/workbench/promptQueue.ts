export type QueuedPrompt = {
    id: string
    prompt: string
    files: File[]
}

export type QueuedPromptDisplay = {
    id: string
    prompt: string
    attachmentCount: number
}

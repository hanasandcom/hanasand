type ChatSession = {
    clientName: string
    conversationId: string
    messages: GPT_ChatMessage[]
    isSending: boolean
    metrics: GPT_ModelMetrics
}

type GptSocketMessage = {
    type?: string
    participants?: number
    client?: GPT_Client
    clients?: GPT_Client[]
    availability?: AIModelAvailability
    conversationId?: string
    title?: string
    updatedAt?: string
    pinned?: boolean
    archived?: boolean
    sidebarPinnedAt?: string | null
    archivedAt?: string | null
    messageId?: string
    count?: number
    index?: number
    preview?: string
    file?: { id: string, name: string, type: string }
    requestId?: string
    assistantMessageId?: string
    turnId?: string
    userMessage?: {
        id: string
        content: string
        createdAt: string
        files?: Array<{ id?: string, name: string, type: string }>
    }
    clientName?: string | null
    delta?: string
    content?: string
    error?: string
    priority?: 'instant' | 'normal' | 'deferred'
    queuePosition?: number
    metrics?: GPT_ModelMetrics
    artifacts?: AIArtifact[]
    toolId?: string
    browserId?: string
    browser?: { id: string, restore?: string, url?: string, title?: string, host?: string, state: 'live' | 'closed', favicon?: string,
        paused?: boolean, activity?: string,
        approval?: { id: string, host: string, action: 'click' | 'type', label: string, text?: string },
        download?: { name: string, data: string, mimeType?: string },
        cursor?: { x: number, y: number, clicked: boolean, source: 'ai' | 'user' },
        frame?: { encoding: 'jpeg', image: string, width: number, height: number } }
    agentReply?: string
    agentDelta?: string
    execution?: { command?: string, output?: string, startedAt: number, endedAt?: number, exitCode?: number, timedOut?: boolean, truncated?: boolean }
    toolLabel?: string
    toolProgressLabel?: string
    webActivity?: { query?: string, error?: string, results?: Array<{ title: string, url: string, excerpt: string, read: boolean }> }
    toolState?: 'running' | 'completed' | 'error'
    toolTargets?: Array<{
        id: string
        name: string
        type: 'vm' | 'host' | 'repository'
        owner?: string; organization?: string; os?: string; cpu?: string; memory?: string; services?: string[]; installed?: string[]
        state?: string
        canManage?: boolean
    }>
}

type AIModelAvailability = {
    state: 'ready' | 'starting' | 'unavailable'
    since: string
    expectedWaitSeconds?: number
}

type GPT_ChatMessage = {
    id: string
    role: GPT_ChatRole
    content: string | Array<{ type: 'text', text: string } | { type: 'image_url', image_url: { url: string } }>
    pending?: boolean
    error?: boolean
}

type GPT_PromptPriority = 'instant' | 'normal' | 'deferred'

type GPT_Client = {
    name: string
    displayName?: string | null
    modelId?: string | null
    profile?: string | null
    ram: GPT_RAM[]
    cpu: GPT_CPU[]
    gpu: GPT_GPU[]
    lanes?: GPT_ModelLaneMetrics[]
    power?: GPT_ModelPowerMetrics
    model: GPT_ModelMetrics
}

type GPT_ModelMetrics = {
    conversationId: string | null
    status: GPT_ModelStatus
    currentTokens: number
    maxTokens: number
    promptTokens: number
    generatedTokens: number
    contextTokens: number
    contextMaxTokens: number
    tps: number
    lastUpdated: string | null
    lastError: string | null
}

type GPT_ModelStatus = 'idle' | 'preparing' | 'generating' | 'error'

type GPT_ChatRole = 'system' | 'user' | 'assistant'

type GPT_RAM = {
    name: string
    load: number
}

type GPT_CPU = {
    name: string
    load: number
}

type GPT_GPU = {
    name: string
    load: number
    memoryUsedMb?: number
    memoryTotalMb?: number
    powerDrawWatts?: number
    powerLimitWatts?: number
    temperatureC?: number
}

type GPT_ModelLaneMetrics = {
    id: string
    index: number
    url: string
    model?: string
    label?: string
    tier?: 'fast' | 'strong'
    gpuIndex: number
    gpuIndices?: number[]
    gpuName: string
    gpuLoad: number
    activeRequests: number
    maxRequests: number
    queuedRequests: number
    availableRequests: number
    contextMaxTokens: number
    memoryUsedMb: number
    memoryTotalMb: number
    powerDrawWatts: number
    powerLimitWatts: number
    temperatureC: number
}

type GPT_ModelPowerMetrics = {
    totalWatts: number
    monthlyKwh: number
    sampledAt: string
}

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
    conversationId?: string
    clientName?: string | null
    delta?: string
    content?: string
    error?: string
    priority?: 'instant' | 'normal' | 'deferred'
    queuePosition?: number
    metrics?: GPT_ModelMetrics
    artifacts?: AIArtifact[]
    toolId?: string
    toolLabel?: string
    toolState?: 'running' | 'completed' | 'error'
    toolDetail?: string | null
    toolTargetType?: 'vm' | 'host' | 'repository'
    toolTargetId?: string
    toolTargetName?: string
    toolTargets?: Array<{
        id: string
        name: string
        type?: 'vm' | 'host' | 'repository'
        targetType?: 'vm' | 'host' | 'repository'
        state?: string
        output?: string
        detail?: string
    }>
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

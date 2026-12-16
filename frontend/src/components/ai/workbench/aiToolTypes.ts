'use client'

export type AiToolCall = {
    action:
        | 'read_share'
        | 'update_share'
        | 'http_request'
        | 'browser_task'
        | 'list_my_chats'
        | 'search_my_chats'
        | 'read_my_chat'
        | 'scaffold_nextjs_docker'
        | 'create_vm'
        | 'create_project'
        | 'run_terminal_command'
        | 'list_my_vms'
        | 'list_hosts'
        | 'inspect_host'
        | 'run_host_task'
        | 'list_my_memory'
        | 'remember_user_fact'
        | 'forget_user_fact'
    shareId?: string
    path?: string
    content?: string
    url?: string
    method?: string
    headers?: Record<string, string>
    body?: string
    projectName?: string
    vmName?: string
    command?: string
    timeoutMs?: number
    captureScreenshot?: boolean
    actions?: Array<{ type: 'scroll', deltaY: number }>
    query?: string
    conversationId?: string
    limit?: number
    projectFiles?: Array<{ path: string, content: string }>
    host?: string
    task?: string
    memoryId?: string
    memoryContent?: string
    memoryOffset?: number
}

export type AiMemoryChange = { action: 'remember' | 'forget'; label: string }

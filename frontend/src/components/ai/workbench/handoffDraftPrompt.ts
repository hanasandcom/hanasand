export function handoffDraftPrompt<T>(send: () => void, publish: () => void, persist: () => Promise<T>) {
    send()
    publish()
    return persist()
}

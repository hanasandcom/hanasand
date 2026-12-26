type Entry = { value?: unknown, updatedAt: number, retryAt: number, failures: number, pending?: Promise<unknown> }
const entries = new Map<string, Entry>()
const MAX_ENTRIES = 128
const MAX_STALE_MS = 5 * 60_000

// Call only after authorization. Log records are shared by Hanasand operators,
// but neither cached data nor an in-flight refresh grants access to a request.
export async function cachedLogQuery<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    let entry = entries.get(key)
    if (!entry) {
        if (entries.size >= MAX_ENTRIES) {
            const oldest = [...entries].find(([, candidate]) => !candidate.pending)
            if (oldest) entries.delete(oldest[0])
            else return load()
        }
        entry = { updatedAt: 0, retryAt: 0, failures: 0 }
        entries.set(key, entry)
    }
    const current = entry
    const age = Date.now() - current.updatedAt
    if (current.value !== undefined && age < ttl) return current.value as T

    if (!current.pending && Date.now() >= current.retryAt) {
        current.pending = load().then(value => {
            current.value = value
            current.updatedAt = Date.now()
            current.retryAt = 0
            current.failures = 0
            return value
        }).catch(error => {
            current.failures++
            current.retryAt = Date.now() + Math.min(60_000, 5000 * 2 ** Math.min(current.failures - 1, 4))
            throw error
        }).finally(() => { current.pending = undefined })
        // Refresh failures must be observed even when returning a previous snapshot.
        void current.pending.catch(() => console.warn('Log snapshot refresh failed; retrying after ' + Math.max(0, current.retryAt - Date.now()) + 'ms.'))
    }
    if (current.value !== undefined && age < MAX_STALE_MS) return current.value as T
    if (current.pending) return current.pending as Promise<T>
    throw new Error('Log snapshot is unavailable. Please retry shortly.')
}

export function restoreLogSnapshot(key: string, value: unknown, updatedAt: number) {
    if (!Number.isFinite(updatedAt) || Date.now() - updatedAt >= MAX_STALE_MS || entries.size >= MAX_ENTRIES) return
    entries.set(key, { value, updatedAt, retryAt: 0, failures: 0 })
}

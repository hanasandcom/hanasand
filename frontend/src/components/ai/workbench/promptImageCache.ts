const databaseName = 'hanasand-ai-prompt-images'
const storeName = 'chat-attachments'
const databaseVersion = 1
export const promptImageCacheLifetimeMs = 24 * 60 * 60 * 1000

type PromptImageRecord = {
    conversationId: string
    expiresAt: number
    files: File[]
}

export type CachedPromptImages = {
    files: File[]
    expiresAt: number
} | null

function openDatabase(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null)
    return new Promise(resolve => {
        try {
            const request = indexedDB.open(databaseName, databaseVersion)
            request.onupgradeneeded = () => {
                if (!request.result.objectStoreNames.contains(storeName)) {
                    request.result.createObjectStore(storeName, { keyPath: 'conversationId' })
                }
            }
            request.onsuccess = () => resolve(request.result)
            request.onerror = () => resolve(null)
        } catch {
            resolve(null)
        }
    })
}

function deleteExpiredRecords(store: IDBObjectStore, now: number) {
    const request = store.openCursor()
    request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) return
        const record = cursor.value as Partial<PromptImageRecord>
        if (typeof record.expiresAt !== 'number' || record.expiresAt <= now) cursor.delete()
        cursor.continue()
    }
}

export async function readCachedPromptImages(conversationId: string): Promise<CachedPromptImages> {
    const database = await openDatabase()
    if (!database || !conversationId) return null
    return new Promise(resolve => {
        let cached: CachedPromptImages = null
        let transaction: IDBTransaction
        try {
            transaction = database.transaction(storeName, 'readwrite')
            const store = transaction.objectStore(storeName)
            const request = store.get(conversationId)
            request.onsuccess = () => {
                const record = request.result as Partial<PromptImageRecord> | undefined
                const now = Date.now()
                if (record && record.expiresAt && record.expiresAt > now && Array.isArray(record.files)) {
                    const files = record.files.filter(isFile)
                    if (files.length) cached = { files, expiresAt: record.expiresAt }
                    else store.delete(conversationId)
                } else if (record) {
                    store.delete(conversationId)
                }
                deleteExpiredRecords(store, now)
            }
            transaction.oncomplete = () => { database.close(); resolve(cached) }
            transaction.onerror = () => { database.close(); resolve(null) }
            transaction.onabort = () => { database.close(); resolve(null) }
        } catch {
            database.close()
            resolve(null)
        }
    })
}

export async function writeCachedPromptImages(conversationId: string, files: FileList | File[] | null) {
    if (!conversationId) return null
    const database = await openDatabase()
    if (!database) return null
    const items = Array.from(files || [])
    const expiresAt = Date.now() + promptImageCacheLifetimeMs
    return new Promise<number | null>(resolve => {
        try {
            const transaction = database.transaction(storeName, 'readwrite')
            const store = transaction.objectStore(storeName)
            if (items.length) {
                store.put({ conversationId, expiresAt, files: items } satisfies PromptImageRecord)
            } else {
                store.delete(conversationId)
            }
            deleteExpiredRecords(store, Date.now())
            transaction.oncomplete = () => { database.close(); resolve(items.length ? expiresAt : null) }
            transaction.onerror = () => { database.close(); resolve(null) }
            transaction.onabort = () => { database.close(); resolve(null) }
        } catch {
            database.close()
            resolve(null)
        }
    })
}

function isFile(value: unknown): value is File {
    return typeof File !== 'undefined' && value instanceof File
}

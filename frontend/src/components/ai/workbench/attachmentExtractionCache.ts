type Extraction = { text: string, images: string[] }
type Stored = Extraction & { key: string, updatedAt: number }

const databaseName = 'hanasand-ai-attachment-extractions'
const storeName = 'extractions'
const ttl = 7 * 24 * 60 * 60 * 1000
let database: Promise<IDBDatabase | null> | undefined

async function openDatabase() {
    if (!globalThis.indexedDB) return null
    database ||= new Promise(resolve => {
        const request = indexedDB.open(databaseName, 1)
        request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'key' })
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => resolve(null)
    })
    return database
}

export async function readAttachmentExtraction(key: string): Promise<Extraction | null> {
    const db = await openDatabase()
    if (!db) return null
    return new Promise(resolve => {
        const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(key)
        request.onsuccess = () => {
            const stored = request.result as Stored | undefined
            if (!stored || Date.now() - stored.updatedAt > ttl) return resolve(null)
            resolve({ text: stored.text, images: stored.images })
        }
        request.onerror = () => resolve(null)
    })
}

export async function writeAttachmentExtraction(key: string, value: Extraction) {
    if (value.text.length > 24 * 1024 * 1024) return
    const db = await openDatabase()
    if (!db) return
    await new Promise<void>(resolve => {
        const transaction = db.transaction(storeName, 'readwrite')
        transaction.objectStore(storeName).put({ ...value, key, updatedAt: Date.now() } satisfies Stored)
        transaction.oncomplete = () => resolve()
        transaction.onerror = () => resolve()
        transaction.onabort = () => resolve()
    })
}

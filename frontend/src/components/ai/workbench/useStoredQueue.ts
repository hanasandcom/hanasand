import {bufferFiles,packFiles,unpackFiles} from './storedFiles'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { QueuedPrompt } from './promptQueue'

type Queue = Record<string, QueuedPrompt[]>
type Update = (previous: Queue) => Queue


// IndexedDB structured cloning keeps the File payloads intact across reloads.
export async function storedQueue(key: string, update?: (items: QueuedPrompt[]) => QueuedPrompt[], retry=true): Promise<QueuedPrompt[]> {
    let pending: File[]=[]
    const connection = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('hanasand.ai.prompts', 1)
        request.onupgradeneeded = () => request.result.createObjectStore('queues')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve(request.result)
    })
    return connection.then(db => new Promise<QueuedPrompt[]>((resolve, reject) => {
        const transaction = db.transaction('queues', update ? 'readwrite' : 'readonly',{durability:'strict'})
        db.close() // Existing transactions finish. Reopen on the next operation.
        const store = transaction.objectStore('queues')
        const read = store.get(key)
        let items: QueuedPrompt[]
        read.onsuccess = () => {
            items = (read.result ?? []).map(unpackFiles)
            if (!update) return
            items = update(items)
            pending=items.flatMap(item=>item.files)
            if (items.length) store.put(items.map(packFiles), key)
            else store.delete(key)
        }
        transaction.oncomplete = () => resolve(items)
        transaction.onabort = () => {
            if(retry && pending.length && transaction.error?.name==='UnknownError'){
                // The write aborted. Re-read under a new lock to include any intervening edits.
                bufferFiles(pending).then(()=>storedQueue(key,update,false)).then(resolve,reject)
            }else reject(transaction.error)
        }
    }))
}

export function useStoredQueue(id: string | null, owner: string | null, notice: (text: string) => void) {
    const key = id && owner ? JSON.stringify([owner, id]) : ''
    const [snapshot, setSnapshot] = useState<{key: string, queue: Queue}>()
    const activeKey = useRef(key)
    activeKey.current = key
    const [leader, setLeader] = useState('')
    const channel = useRef<BroadcastChannel | null>(null)
    const memory = useRef(new Map<string, QueuedPrompt[]>())
    const sync = useCallback(async (change?: Update) => {
        if (!id || !key) return
        const update = change ? (items: QueuedPrompt[]) => change({ [id]: items })[id] : undefined
        let items = memory.current.get(key)
        if (!items) {
            try {
                items = await storedQueue(key, update)
                if (change && activeKey.current === key) channel.current?.postMessage(key)
            } catch {
                if(!change && owner?.startsWith('user:'))return false
                if(change && owner?.startsWith('user:')){
                    notice('Could not save the queue. Your message is still in the composer.')
                    return false
                }
                items = memory.current.get(key) ?? (snapshot?.key === key ? snapshot.queue[id] : [])
                memory.current.set(key, items)
                notice('Browser storage unavailable. Queued messages will only stay in this tab.')
            }
        }
        if(memory.current.has(key) && update && owner?.startsWith('user:')){
            memory.current.delete(key)
            notice('Storage unavailable. Retry to save the message.')
            return false
        }
        if (memory.current.has(key) && update) {
            items = update(items)
            memory.current.set(key, items)
        }
        if (key === activeKey.current) setSnapshot({ key, queue: { [id]: items } })
        return true
    }, [id, key, notice, snapshot,owner])
    const latest = useRef(sync)
    latest.current = sync
    useEffect(() => {
        if (!key) return
        let closed = false
        let retry: ReturnType<typeof setTimeout>
        const refresh = async () => {
            if (closed) return
            const ok = await latest.current()
            clearTimeout(retry)
            if (!closed && !ok) retry = setTimeout(refresh, 1500)
        }
        const bus = typeof BroadcastChannel === 'function' ? new BroadcastChannel('hanasand.ai.queue') : null
        channel.current = bus
        if (bus) bus.onmessage = event => { if (event.data === key) refresh() }
        refresh()
        let release: () => void
        const lifetime = new Promise<void>(resolve => { release = resolve })
        const takeOver = async () => {
            if (closed) return
            await refresh()
            if (!closed) setLeader(key)
            await lifetime
        }
        if (navigator.locks) void navigator.locks.request('ai.queue:' + key, takeOver)
        else void takeOver()
        return () => {
            closed = true
            clearTimeout(retry)
            channel.current = null
            bus?.close()
            release()
            setLeader('')
        }
    }, [key])
    return {
        queuedPromptsByConversation: snapshot?.key === key ? snapshot.queue : {},
        setQueuedPromptsByConversation: sync,
        queueReady: Boolean(key && leader === key && snapshot?.key === key),
    }
}

import { afterEach, beforeEach, expect, test } from 'bun:test'
import { promptImageTransfer } from '../src/components/ai/workbench/imageAttachments'
import { createPromptTurnMessages } from '../src/components/ai/workbench/promptTurnMessages'

const requests: Upload[] = []
class Upload {
    upload: { onprogress: (event: { loaded: number }) => void } = { onprogress: () => {} }
    key = ''
    aborted = false
    status = 200
    responseText = ''
    onload = () => {}
    onabort = () => {}
    onerror = () => {}
    open() {}
    setRequestHeader(name: string, value: string) {
        if (name === 'x-cdn-upload-key') this.key = value
    }
    send() { requests.push(this) }
    abort() { this.aborted = true; this.onabort() }
    complete(id: string) { this.responseText = JSON.stringify({ id }); this.onload() }
}

const original = {
    document: Object.getOwnPropertyDescriptor(globalThis, 'document'),
    XMLHttpRequest: Object.getOwnPropertyDescriptor(globalThis, 'XMLHttpRequest'),
}
beforeEach(() => {
    requests.length = 0
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { cookie: '' } })
    Object.defineProperty(globalThis, 'XMLHttpRequest', { configurable: true, value: Upload })
})
afterEach(() => {
    for (const key of ['document', 'XMLHttpRequest'] as const) {
        if (original[key]) Object.defineProperty(globalThis, key, original[key])
        else Reflect.deleteProperty(globalThis, key)
    }
})

function transfer() {
    return promptImageTransfer({} as WebSocket, 'chat', 'message')
}

test('cancelling a large upload and immediately retrying preserves its key and attaches it once', async () => {
    const file = new File([new Uint8Array(12 * 1024 * 1024)], 'data.bin')
    const progress: number[] = []
    const cancel = new AbortController()
    const first = transfer().prepare([file], true, bytes => progress.push(bytes), cancel.signal)
    requests[0].upload.onprogress({ loaded: 32000 })
    requests[0].upload.onprogress({ loaded: 64000 })
    expect(progress).toEqual([0, 32000, 64000])
    cancel.abort()
    const failed = first.catch(error => error)
    const retry = transfer().prepare([file], true)
    expect(await failed).toBeInstanceOf(Error)
    expect(requests).toHaveLength(2)
    expect(requests[0].aborted).toBe(true)
    expect(requests[0].key).toBeTruthy()
    expect(requests[1].key).toBe(requests[0].key)
    requests[1].complete('stored')
    const { uploadedFiles } = await retry
    const { userMessage } = createPromptTurnMessages('chat', 'read', 'model', [file], undefined, uploadedFiles)
    expect(userMessage.metadata?.files).toHaveLength(1)
    expect(userMessage.metadata?.files).toMatchObject([{ id: 'stored', size: file.size }])
})

test('a failed batch stops sibling requests and reuses finished uploads on retry', async () => {
    const files = ['a', 'b', 'c'].map(name => new File([name], name))
    const first = transfer().prepare(files, true)
    requests[0].complete('a')
    requests[1].onerror()
    await expect(first).rejects.toThrow('Could not upload b')
    expect(requests[2].aborted).toBe(true)
    const retry = transfer().prepare(files, true)
    expect(requests).toHaveLength(5)
    requests[3].complete('b')
    requests[4].complete('c')
    expect((await retry).uploadedFiles?.map(file => file.id)).toEqual(['a', 'b', 'c'])
})

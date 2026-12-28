import config from '@/config'
import { uploadTimeoutForFileSize } from './uploadTimeout'
import { getCookie } from 'hanasand/cookies'

type PostFileProps = {
    name: string
    file: File
    description?: string
    path?: string
    type: string
    restorePrivate?: boolean
    onProgress?: (loaded: number, total: number) => void
    signal?: AbortSignal
    uploadKey?: string
}

export async function postFile({ name, file, description, path, type, restorePrivate = false,
    onProgress, signal, uploadKey }: PostFileProps) {
    try {
        const formData = new FormData()
        formData.append('name', name)
        formData.append('file', file)

        if (description) {
            formData.append('description', description)
        }

        if (path) {
            formData.append('path', path)
        }

        formData.append('type', type)
        if (restorePrivate) formData.append('restorePrivate', 'true')
        const token = getCookie('access_token')
        const userId = getCookie('id')
        const headers = token && userId ? {
            Authorization: `Bearer ${token}`,
            id: userId
        } : undefined
        const requestHeaders = { ...headers, ...(uploadKey ? { 'x-cdn-upload-key': uploadKey } : {}) }
        if (onProgress || signal) return await uploadWithProgress(formData, requestHeaders, file.size, signal, onProgress)
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), uploadTimeoutForFileSize(file.size, config.abortTimeout * 10))
        try {
            const response = await fetch(`${config.url.cdn}/files`, {
                method: 'POST', body: formData, headers: requestHeaders, signal: controller.signal,
            })
            if (response.status === 409) return 409
            if (!response.ok) return response.status
            return await response.json()
        } finally {
            clearTimeout(timeout)
        }
    } catch (error) {
        console.error(`Error uploading file: ${error}`)
        return null
    }
}

function uploadWithProgress(formData: FormData, headers: Record<string, string> | undefined, size: number,
    signal?: AbortSignal, onProgress?: (loaded: number, total: number) => void) {
    return new Promise<number | Record<string, unknown>>(resolve => {
        const xhr = new XMLHttpRequest()
        let settled = false
        const finish = (result: number | Record<string, unknown>) => {
            if (settled) return
            settled = true
            signal?.removeEventListener('abort', abort)
            resolve(result)
        }
        const abort = () => xhr.abort()
        xhr.open('POST', `${config.url.cdn}/files`)
        xhr.withCredentials = true
        xhr.timeout = uploadTimeoutForFileSize(size, config.abortTimeout * 10)
        for (const [key, value] of Object.entries(headers || {})) xhr.setRequestHeader(key, value)
        xhr.upload.onprogress = event => onProgress?.(Math.min(size, event.loaded), size)
        xhr.onload = () => {
            if (xhr.status === 409) return finish(409)
            if (xhr.status < 200 || xhr.status >= 300) return finish(xhr.status)
            try { finish(JSON.parse(xhr.responseText) as Record<string, unknown>) }
            catch { finish(xhr.status) }
        }
        xhr.onerror = () => finish(0)
        xhr.ontimeout = () => finish(0)
        xhr.onabort = () => finish(0)
        signal?.addEventListener('abort', abort, { once: true })
        if (signal?.aborted) abort()
        else xhr.send(formData)
    })
}

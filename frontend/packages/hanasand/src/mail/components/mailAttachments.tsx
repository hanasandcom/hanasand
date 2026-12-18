import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { zipSync } from 'fflate'
import { useMailUiApi, type MailDraftAttachment } from '../api.js'
import type { MailAttachment, MailMessage, MailReputation } from '../types.js'
import { isMailReputationClear } from '../reputation.js'
import { prettyBytes } from './mailFormatting.js'

export async function fileToDraftAttachment(file: File): Promise<MailDraftAttachment> {
    const buffer = await file.arrayBuffer()
    return { name: file.name, type: file.type || 'application/octet-stream', size: file.size, contentBase64: arrayBufferToBase64(buffer) }
}

export function AttachmentPreview({ attachment, mailboxUser, reputation, checking, preview }: {
    attachment: MailAttachment, mailboxUser: string, reputation?: MailReputation, checking: boolean, preview?: () => void
}) {
    const api = useMailUiApi()
    const [url, setUrl] = useState('')
    const [error, setError] = useState(false)
    const [downloading, setDownloading] = useState(false)
    const allowedByReputation = !checking && isMailReputationClear(reputation)
    const isImage = isInlineAttachmentType(attachment.type) && rasterFilename(attachment.name)

    useEffect(() => {
        const controller = new AbortController()
        let objectUrl = ''
        setUrl('')
        setError(false)
        const request = isImage
            ? api.fetchMailImagePreview(mailboxUser, attachment.blobId, attachment.name, controller.signal).then(async response => sanitizeRaster(await response.blob(), response.headers.get('x-mail-preview-type') || response.headers.get('content-type') || ''))
            : allowedByReputation ? api.fetchMailBlob(mailboxUser, attachment.blobId, attachment.name, controller.signal).then(response => response.blob()) : null
        if (request) void request.then(blob => {
            if (controller.signal.aborted) return
            objectUrl = URL.createObjectURL(blob)
            setUrl(objectUrl)
        }).catch(() => { if (!controller.signal.aborted) setError(true) })
        return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
    }, [api, mailboxUser, attachment.blobId, attachment.name, allowedByReputation, isImage])

    const blockedMessage = checking ? 'Checking VirusTotal…' : reputation?.status === 'known' && (reputation.flagged ?? 0) > 0
        ? 'Download blocked because VirusTotal found a potential threat.'
        : 'VirusTotal could not confirm this attachment is clear, so it remains blocked.'

    async function downloadOriginal() {
        if (!allowedByReputation || downloading) return
        setDownloading(true)
        try {
            const response = await api.fetchMailBlob(mailboxUser, attachment.blobId, attachment.name)
            triggerDownload(await response.blob(), attachment.name)
        } catch { setError(true) } finally { setDownloading(false) }
    }

    if (isImage) return (
        <div className='group relative aspect-square min-w-0 overflow-hidden rounded-lg border border-ui-border bg-ui-panel'>
            {url ? <button type='button' className='block h-full w-full cursor-zoom-in'
                onClick={() => preview ? preview() : window.open(url, '_blank', 'noopener,noreferrer')}
                 aria-label={`Preview ${attachment.name}`}>
                    <img src={url} alt={attachment.name} className='h-full w-full object-cover' loading='lazy' /></button>
                : <div className='flex h-full items-center justify-center p-3 text-center text-xs text-ui-muted'>{error ? 'Preview unavailable.' : 'Loading preview…'}</div>}
            <button type='button' onClick={() => void downloadOriginal()} disabled={!allowedByReputation || downloading} title={allowedByReputation ? `Download ${attachment.name}` : blockedMessage} aria-label={`Download ${attachment.name}`} className='absolute right-2 top-2 rounded-md bg-black/70 p-2 text-white opacity-100 transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100'><Download className='h-4 w-4' /></button>
            <div className='absolute inset-x-0 bottom-0 truncate bg-black/70 px-2 py-1.5 text-[11px] text-white' title={attachment.name}>{attachment.name} <span className='text-white/70'>· {prettyBytes(attachment.size)}</span></div>
        </div>
    )

    return <button type='button' disabled={!allowedByReputation || downloading} onClick={() => void downloadOriginal()} aria-disabled={!allowedByReputation || downloading} className='w-full rounded-lg border border-ui-border bg-ui-raised p-2.5 text-left text-[11px] text-ui-muted transition hover:bg-ui-panel disabled:cursor-not-allowed disabled:opacity-70'>
        <p className='truncate font-medium text-ui-text'>{attachment.name}</p>
        <p className='mt-1 text-[10px] text-ui-muted'>{error ? 'Unable to load attachment.' : downloading ? 'Downloading…' : !allowedByReputation ? blockedMessage : `${attachment.type} · ${prettyBytes(attachment.size)}`}</p>
    </button>
}

export async function downloadAllImages(attachments: MailAttachment[], mailboxUser: string,
    api: ReturnType<typeof useMailUiApi>, reputations: Map<string, MailReputation>, checking: boolean) {
    if (checking) return
    const safe = attachments.filter(item => isInlineAttachmentType(item.type) && rasterFilename(item.name) && isMailReputationClear(reputations.get(item.blobId)))
    if (!safe.length) return
    const entries: Record<string, Uint8Array> = {}
    const used = new Set<string>()
    let totalBytes = 0
    for (const attachment of safe) {
        try {
            const response = await api.fetchMailBlob(mailboxUser, attachment.blobId, attachment.name)
            const cleanName = uniqueFilename(attachment.name, used)
            const bytes = new Uint8Array(await response.arrayBuffer())
            if (totalBytes + bytes.byteLength > 200 * 1024 * 1024) break
            entries[cleanName] = bytes
            totalBytes += bytes.byteLength
        } catch { /* omit files that fail the same safe-download check */ }
    }
    const names = Object.keys(entries)
    if (!names.length) return
    if (names.length === 1) {
        triggerDownload(new Blob([entries[names[0]].buffer as ArrayBuffer], { type: 'application/octet-stream' }), names[0])
        return
    }
    triggerDownload(new Blob([zipSync(entries).buffer as ArrayBuffer], { type: 'application/zip' }), 'images.zip')
}

export function isInlineAttachmentType(value: string) {
    return ['image/gif', 'image/jpeg', 'image/png', 'image/webp'].includes(value.split(';', 1)[0].trim().toLowerCase())
}

function rasterFilename(name: string) { return /\.(?:png|jpe?g|gif|webp)$/i.test(name) }

export async function sanitizeRaster(blob: Blob, type: string): Promise<Blob> {
    if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(type)) throw new Error('Unsupported image preview type.')
    const source = new Blob([await blob.arrayBuffer()], { type })
    const bitmap = await createImageBitmap(source)
    try {
        if (bitmap.width <= 0 || bitmap.height <= 0 || bitmap.width > 12000 || bitmap.height > 12000 || bitmap.width * bitmap.height > 24_000_000) throw new Error('Image is too large to preview.')
        const scale = Math.min(1, 1200 / bitmap.width, 1200 / bitmap.height)
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(bitmap.width * scale))
        canvas.height = Math.max(1, Math.round(bitmap.height * scale))
        const context = canvas.getContext('2d', { alpha: true })
        if (!context) throw new Error('Image preview is unavailable.')
        context.drawImage(bitmap, 0, 0)
        return await new Promise((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Unable to encode image preview.')), 'image/png'))
    } finally { bitmap.close() }
}

function triggerDownload(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

function uniqueFilename(name: string, used: Set<string>) {
    const base = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 180) || 'image'
    let candidate = base
    let suffix = 2
    while (used.has(candidate)) candidate = `${base.replace(/(\.[^.]+)?$/, `-${suffix++}$1`)}`
    used.add(candidate)
    return candidate
}

export function withInlineAttachments(message: MailMessage, _mailboxUser: string, blobUrls: Record<string, string> = {}) {
    let html = message.htmlBody
    for (const attachment of message.attachments) if (attachment.cid) {
        const url = isInlineAttachmentType(attachment.type) ? blobUrls[attachment.blobId] || '' : ''
        html = html.replaceAll(`cid:${attachment.cid}`, url).replaceAll(`cid:<${attachment.cid}>`, url)
    }
    return html
}

export function arrayBufferToBase64(buffer: ArrayBuffer) {
    let binary = ''
    const bytes = new Uint8Array(buffer)
    for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
    return btoa(binary)
}

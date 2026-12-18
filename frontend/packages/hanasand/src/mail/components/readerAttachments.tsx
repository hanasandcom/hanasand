'use client'

import { useEffect, useRef, useState } from 'react'
import type { MailMessage } from '../types.js'
import { useMailUiApi } from '../api.js'
import { isMailReputationClear } from '../reputation.js'
import { AttachmentPreview, downloadAllImages, isInlineAttachmentType, sanitizeRaster } from './mailAttachments.js'
import type { useMailMessageContent } from './useMailMessageContent.js'
import { toolbarButton } from './utils.js'

type Props = { message: MailMessage, user: string, content: ReturnType<typeof useMailMessageContent> }
export function ReaderAttachments({ message, user, content }: Props) {
    const api = useMailUiApi()
    const modal = useRef<HTMLDialogElement>(null)
    const start = useRef(0)
    const [selected, setSelected] = useState<string[] | null>(null)
    const [hidden, setHidden] = useState(false)
    const [index, setIndex] = useState(-1)
    const [url, setUrl] = useState('')
    const [notice, setNotice] = useState('')
    const images = message.attachments.filter(file => isInlineAttachmentType(file.type) && /\.(png|jpe?g|gif|webp)$/i.test(file.name))
    const current = images[index]
    const { currentAttachmentReputations: checks, remoteContentPending: pending } = content
    const cleared = images.filter(file => !pending && isMailReputationClear(checks.get(file.blobId)))
    const saving = selected ? cleared.filter(file => selected.includes(file.blobId)) : cleared
    useEffect(() => {
        if (!current) return
        const controller = new AbortController()
        let objectUrl = ''
        setUrl('')
        setNotice('')
        void api.fetchMailImagePreview(user, current.blobId, current.name, controller.signal)
            .then(async response => sanitizeRaster(await response.blob(),
                response.headers.get('x-mail-preview-type') || response.headers.get('content-type') || ''))
            .then(blob => {
                if (controller.signal.aborted) return
                objectUrl = URL.createObjectURL(blob)
                setUrl(objectUrl)
            }).catch(() => { if (!controller.signal.aborted) setNotice('Preview unavailable.') })
        return () => {
            controller.abort()
            if (objectUrl) URL.revokeObjectURL(objectUrl)
        }
    }, [api, current, user])
    if (!message.attachments.length) return null
    function move(step: number) { setIndex(i => (i + step + images.length) % images.length) }
    return <section className='min-w-0 shrink-0 rounded-xl border border-ui-border p-3'>
        <div className='flex flex-wrap items-center gap-2 text-sm'>
            <button aria-expanded={!hidden} onClick={() => setHidden(!hidden)}>
                {hidden ? '▸' : '▾'} Attachments ({message.attachments.length})
            </button>
            {!!images.length && <>
                <button className={toolbarButton} onClick={() => setSelected(selected ? null : [])}>
                    {selected ? 'Cancel' : 'Select'}
                </button>
                <button className={toolbarButton} disabled={!saving.length}
                    onClick={() => void downloadAllImages(saving, user, api, checks, pending)}>
                    {selected ? 'Save selected' : 'Save all images'} ({saving.length})
                </button>
            </>}
        </div>
        {!hidden && <div className='mt-2 flex gap-3 overflow-x-auto'>
            {message.attachments.map(file => <div key={file.blobId} className='w-40 shrink-0'>
                {selected && cleared.includes(file) && <input type='checkbox' aria-label={'Select ' + file.name}
                    checked={selected.includes(file.blobId)}
                    onChange={e => setSelected(e.target.checked
                        ? [...selected, file.blobId] : selected.filter(id => id !== file.blobId))} />}
                <AttachmentPreview attachment={file} mailboxUser={user} reputation={checks.get(file.blobId)} checking={pending}
                    preview={() => { setIndex(images.indexOf(file)); modal.current?.showModal() }} />
                <p className='text-xs text-ui-muted'>{pending ? 'Checking…' : isMailReputationClear(checks.get(file.blobId))
                    ? 'Cleared for download' : 'Download blocked'}</p>
            </div>)}
        </div>}
        <dialog ref={modal} className='m-auto max-w-[95vw] rounded-xl bg-ui-panel p-4 text-ui-text backdrop:bg-black/70'
            onClose={() => setIndex(-1)} onKeyDown={e => {
                if (e.key === 'ArrowRight') move(1)
                if (e.key === 'ArrowLeft') move(-1)
            }} onTouchStart={e => { start.current = e.touches[0].clientX }} onTouchEnd={e => {
                const delta = start.current - e.changedTouches[0].clientX
                if (Math.abs(delta) > 50) move(Math.sign(delta))
            }}>
            <button onClick={() => modal.current?.close()}>Close</button>
            {current && <>
                <p>{current.name} · {index + 1} / {images.length}</p>
                {url && <img src={url} alt={current.name} className='max-h-[70vh] max-w-full object-contain' />}
                <div className='flex flex-wrap gap-3'>
                    <button onClick={() => move(-1)}>← Previous</button>
                    <button onClick={() => move(1)}>Next →</button>
                    <button disabled={!cleared.includes(current)}
                        onClick={() => void downloadAllImages([current], user, api, checks, pending)}>Download</button>
                    <button onClick={() => {
                        if (window.confirm('Report the message containing this attachment for illegal content?')) {
                            void api.messageAction(message.id, { action: 'report-illegal', mailboxUser: user })
                                .then(() => setNotice('Report submitted.')).catch(() => setNotice('Report failed.'))
                        }
                    }}>Report</button>
                </div>
                <p role='status'>{notice}</p>
            </>}
        </dialog>
    </section>
}

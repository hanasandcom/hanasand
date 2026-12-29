import { TextThumbnail } from './TextThumbnail'
import { modelCompanions } from './modelCompanions'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Box, FileArchive, FileText, Headphones, MoreHorizontal } from 'lucide-react'
import config from '@/config'
import { getCookie } from 'hanasand/cookies'
import { archiveFiles } from '../workbench/archiveReader'
import { PdfPages } from './PdfPages'
import { WavePlayer } from './WavePlayer'
import { attachmentKind } from './attachmentTypes'
import { AttachmentViewer } from './AttachmentViewer'
import type { AttachmentReference } from './attachmentCitation'

const Model = lazy(() => import('./ModelPreview'))
export function AttachmentCard({ id, name, mime, reference, draft, siblings, localFiles }: {
    id: string, name: string, mime: string, draft?: File, siblings?: Array<{ id?: unknown, name?: unknown }>, localFiles?: FileList | null, reference?: AttachmentReference,
}) {
    const type = attachmentKind(name, mime)
    const plainText = type === 'Text' && (/\.txt$/i.test(name) || mime.split(';')[0] === 'text/plain')
    const Icon = type === 'ZIP' ? FileArchive : type === 'Audio' ? Headphones : type === '3D' ? Box : FileText
    const extension = /\.[a-z0-9]{1,10}$/i.exec(name)?.[0] || ''
    const iconClass = `mx-auto my-6 ${type === 'ZIP' ? 'text-amber-400' : 'text-teal-400'}`
    const card = useRef<HTMLDivElement>(null)
    const [open, show] = useState(false)
    const [visible, setVisible] = useState(false)
    const [file, setFile] = useState<File>()
    const [companionFiles, setCompanionFiles] = useState<File[]>([])
    const [failed, setFailed] = useState(false)
    const [playing, setPlaying] = useState(false)
    const [menu, setMenu] = useState(false)
    const [entries, setEntries] = useState<File[]>()
    const [viewerReference, setViewerReference] = useState<AttachmentReference>()
    const closeTimer = useRef<number | undefined>(undefined)
    const cardStyle = [
        'group relative flex flex-col size-32 shrink-0 overflow-hidden rounded-2xl border border-ui-border',
        'shadow-sm transition hover:border-ui-muted/50',
        type === 'Audio' ? 'bg-violet-400/10' : 'bg-ui-canvas',
    ].join(' ')
    const needed = (visible && !plainText) || open || playing
    useEffect(() => () => window.clearTimeout(closeTimer.current), [])
    useEffect(() => {
        if (!reference || reference.id !== id) return
        setViewerReference(reference)
        show(true)
    }, [id, reference])
    useEffect(() => {
        if (!card.current || (!plainText && !['PDF', 'Audio', 'ZIP', '3D'].includes(type))) return
        const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '160px' })
        observer.observe(card.current)
        return () => observer.disconnect()
    }, [type, plainText])
    useEffect(() => {
        if (draft) {
            setFile(draft)
            setCompanionFiles(/\.gltf$/i.test(name) ? Array.from(localFiles || []).filter(item => item !== draft) : [])
            return
        }
        if (!needed || !id) { setFile(undefined); return }
        setFailed(false)
        const controller = new AbortController()
        fetch(config.url.cdn + '/files/' + encodeURIComponent(id), {
            headers: { Authorization: 'Bearer ' + getCookie('access_token'), id: String(getCookie('id')) },
            credentials: 'include', cache: 'no-store', signal: controller.signal,
        }).then(async response => {
            if (!response.ok) throw Error()
            const blob = await response.blob()
            if (!controller.signal.aborted) {
                const content = new File([blob], name, { type: mime })
                const companions = await modelCompanions(content, siblings || [], async (key, filename) => {
                    const sibling = await fetch(config.url.cdn + '/files/' + encodeURIComponent(key), {
                        credentials: 'include', cache: 'no-store', signal: controller.signal,
                        headers: { Authorization: 'Bearer ' + getCookie('access_token'), id: String(getCookie('id')) },
                    })
                    if (!sibling.ok) throw Error('Missing companion')
                    return new File([await sibling.blob()], filename)
                }).catch(() => [])
                if (!controller.signal.aborted) {
                    setCompanionFiles(companions)
                    setFile(content)
                }
            }
        }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
        return () => controller.abort()
    }, [needed, id, name, mime, draft, siblings, localFiles])
    useEffect(() => {
        if (type !== 'ZIP' || !visible || !file) { setEntries(undefined); return }
        let active = true
        archiveFiles(file, { bytes: 32 * 1024 * 1024, count: 150 }).then(items => active && setEntries(items))
            .catch(() => active && setEntries([]))
        return () => { active = false }
    }, [file, type, visible])
    return <>
        <div ref={card} title={name} className={cardStyle}>
            <button type='button' disabled={!id && !draft} aria-label={'Preview ' + name} onClick={() => {
                window.clearTimeout(closeTimer.current)
                setPlaying(false)
                show(true)
            }}
            className={'relative block min-h-0 w-full flex-1 overflow-hidden hover:bg-ui-muted/10 ' + (type === 'Audio'
                ? '' : type === '3D' ? 'bg-linear-to-br from-sky-400/20 to-indigo-400/5' : 'bg-ui-panel/60')}>
                {plainText && (draft || visible) ? <TextThumbnail key={id || name} draft={draft} id={id}/> :
                    type === 'PDF' && file ? <PdfPages file={file} small/> :
                        type === 'ZIP' && file ? <ArchivePreview entries={entries} size={file.size}/> :
                            type === '3D' && file ? <Suspense fallback={<Box className='mx-auto my-6 text-sky-400' size={22}/> }>
                                <Model file={file} companionFiles={companionFiles} compact/>
                            </Suspense> :
                                <Icon className={type === 'Audio' ? 'mx-auto text-violet-400' : iconClass} size={22} strokeWidth={1.7}/>}
            </button>
            {type === 'Audio' && file && <div className='shrink-0 px-2 pb-7'>
                <WavePlayer file={file} compact onPlaying={setPlaying}/>
            </div>}
            <div className='pointer-events-none absolute bottom-1.5 left-1.5 flex max-w-[calc(100%-0.75rem)] items-center rounded-full bg-ui-raised/90 px-1.5 py-0.5 text-[10px] font-medium leading-[14px] text-ui-text shadow-sm ring-1 ring-ui-border/60 backdrop-blur-sm' title={name}>
                <span className='truncate'>{failed ? 'File unavailable' : name.slice(0, name.length - extension.length)}</span>
                {!failed && extension && <span className='shrink-0'>{extension}</span>}
            </div>
            {!draft && <button type='button' aria-label={'File actions for ' + name} aria-expanded={menu} title='File actions'
                onClick={() => setMenu(value => !value)}
                className={['absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-ui-canvas/85 text-ui-text',
                    'opacity-70 hover:bg-ui-muted/15 hover:text-ui-text sm:opacity-0 sm:group-hover:opacity-100'].join(' ')}>
                <MoreHorizontal size={15}/>
            </button>}
            {menu && <FileMenu file={file} name={name} open={() => {
                window.clearTimeout(closeTimer.current)
                setMenu(false)
                setPlaying(false)
                show(true)
            }} close={() => setMenu(false)}/>}
        </div>
        {open && <AttachmentViewer file={file} name={name} failed={failed} storageKey={id} reference={viewerReference} close={() => {
            window.clearTimeout(closeTimer.current)
            closeTimer.current = window.setTimeout(() => { show(false); setViewerReference(undefined) }, 220)
        }} companionFiles={companionFiles}/ >}
    </>
}

function ArchivePreview({ entries, size }: { entries?: File[], size: number }) {
    const archiveSize = size < 1024 ? `${size} B` : size < 1024 * 1024
        ? `${(size / 1024).toFixed(1)} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`
    return <div className='flex h-full flex-col justify-center px-2.5 text-left'>
        {entries?.length ? <>
            <span className='mb-1 text-[10px] font-medium text-amber-300'>
                {entries.length} {entries.length === 1 ? 'file' : 'files'} · {archiveSize}
            </span>
            {entries.slice(0, 2).map((file, index) => <span key={index} title={file.name}
                className='truncate text-[10px] leading-4 text-ui-muted'>{file.name}</span>)}
        </> : <span className='text-[10px] text-ui-muted'>{entries ? 'Empty or unsupported archive' : 'Reading archive…'}</span>}
    </div>
}

function FileMenu({ file, name, open, close }: { file?: File, name: string, open: () => void, close: () => void }) {
    return <div className='absolute inset-x-1 top-1 z-10 rounded-xl border border-ui-border bg-ui-canvas p-1.5 text-xs shadow-xl'>
        <button type='button' onClick={open} className='w-full rounded-lg px-1 py-2 text-left hover:bg-ui-muted/10'>Open preview</button>
        <button type='button' disabled={!file} onClick={() => {
            if (!file) return
            const url = URL.createObjectURL(file)
            const link = document.createElement('a')
            link.href = url
            link.download = name.split('/').pop() || 'file'
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 60000)
            close()
        }} className='w-full rounded-lg px-1 py-2 text-left hover:bg-ui-muted/10 disabled:opacity-40'>Download</button>
    </div>
}

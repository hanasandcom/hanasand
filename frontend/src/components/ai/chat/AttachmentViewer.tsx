import { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { ArrowLeft, Download, Maximize2, X } from 'lucide-react'
import { WavePlayer } from './WavePlayer'
import { PdfPages } from './PdfPages'
import { ArchiveTree } from './ArchiveTree'
import { attachmentKind } from './attachmentTypes'
import { archiveFiles } from '../workbench/archiveReader'
import type { AttachmentReference } from './attachmentCitation'

const Model = lazy(() => import('./ModelPreview'))
export function AttachmentViewer({ file, name, failed, storageKey, close, onFrame, companionFiles = [], reference }: {
    onFrame?: (result: string) => void, companionFiles?: File[], file?: File, name: string,
    failed: boolean, storageKey: string, close: () => void, reference?: AttachmentReference,
}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [stack, navigate] = useState<File[]>([])
    const [fullscreen, setFullscreen] = useState(false)
    const current = stack.at(-1) ?? file
    useEffect(() => {
        const node = dialog.current
        node?.showModal()
        const update = () => setFullscreen(document.fullscreenElement === node)
        document.addEventListener('fullscreenchange', update)
        return () => document.removeEventListener('fullscreenchange', update)
    }, [])
    function download() {
        if (!current) return
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([current], { type: 'application/octet-stream' }))
        link.download = current.name.split('/').pop() || 'file'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    }
    function toggleFullscreen() {
        if (fullscreen) void document.exitFullscreen()
        else void dialog.current?.requestFullscreen()
    }
    const dialogClass = [
        'm-auto w-[94vw] max-w-4xl overflow-hidden rounded-2xl border border-ui-border',
        'attachment-preview-dialog bg-ui-canvas text-inherit backdrop:bg-black/60',
        fullscreen ? '!h-screen !w-screen !max-w-none !rounded-none' : '',
    ].join(' ')
    return <dialog ref={dialog} onClose={close} aria-label='File preview'
        className={dialogClass}>
        <div className={fullscreen ? 'flex h-full flex-col' : 'flex max-h-[85dvh] flex-col'}>
            <header className='flex shrink-0 items-center gap-4 border-b border-ui-border p-4 text-sm'>
                {!!stack.length && <button aria-label='Back to archive' onClick={() => navigate(stack.slice(0, -1))}>
                    <ArrowLeft size={18}/>
                </button>}
                <strong className='flex-1 truncate'>{current?.name ?? name}</strong>
                <button disabled={!current} onClick={download} aria-label='Download file'><Download size={18}/></button>
                <button onClick={toggleFullscreen}
                    aria-label={fullscreen ? 'Exit fullscreen preview' : 'Fullscreen preview'}><Maximize2 size={18}/></button>
                <button onClick={() => dialog.current?.close()} aria-label='Close preview'><X size={18}/></button>
            </header>
            {current ? <section className='min-h-0 flex-1 overflow-auto'>
                <Content onFrame={onFrame} companionFiles={stack.length ? [] : companionFiles} key={stack.length}
                    file={current} depth={stack.length} storageKey={storageKey} fullscreen={fullscreen}
                    reference={stack.length ? undefined : reference} select={item => navigate([...stack, item])}/>
            </section> : <p className='p-6'>{failed ? 'File unavailable' : 'Loading…'}</p>}
        </div>
    </dialog>
}

function Content({ file, depth, storageKey, select, fullscreen, onFrame, companionFiles = [], reference }: {
    onFrame?: (result: string) => void, companionFiles?: File[], file: File, depth: number,
    storageKey: string, select: (file: File) => void, fullscreen?: boolean, reference?: AttachmentReference,
}) {
    const [mode, change] = useState(attachmentKind(file.name, file.type))
    const [url, setUrl] = useState('')
    const [entries, list] = useState<File[]>()
    const inspected = useRef(false)
    const [text, read] = useState('')
    const [offset, move] = useState(0)
    const chunk = 65536
    useEffect(() => {
        let active = true
        if (mode === 'ZIP' && depth < 2) {
            archiveFiles(file, { bytes: 32 * 1024 * 1024, count: 150 }).then(files => active && list(files))
                .catch(() => active && list([]))
        } else if (mode === 'Text') {
            file.slice(offset, offset + chunk).text().then(value => {
                if (!active) return
                const modelFile = /"type"\s*:\s*"(Object|BufferGeometry)"/i.test(value) && /"metadata"/.test(value)
                if (!offset && /\.json$/i.test(file.name) && modelFile && !inspected.current) change('3D')
                inspected.current = true
                read(value)
            })
        } else if (['Video', 'Image'].includes(mode)) {
            const formats: Record<string, string> = {
                mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg',
                mp4: 'video/mp4', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
            }
            const type = formats[file.name.split('.').pop()!.toLowerCase()] || file.type
            const sourceType = /^(audio|video|image)\//.test(type) ? type : 'application/octet-stream'
            const src = URL.createObjectURL(new Blob([file], { type: sourceType }))
            setUrl(src)
            return () => URL.revokeObjectURL(src)
        }
        return () => { active = false }
    }, [depth, file, mode, offset])
    if (mode === 'PDF') return <PdfPages file={file} storageKey={`${storageKey}:${file.name}`}
        fullscreen={fullscreen} initialPage={reference?.page}/>
    if (mode === 'Text') return <>
        <pre className='overflow-auto whitespace-pre-wrap break-all p-4 text-xs'>{text}</pre>
        {file.size > chunk && <div className='flex justify-between p-3 text-xs'>
            <button disabled={!offset} onClick={() => move(offset - chunk)}>Previous</button>
            {1 + offset / chunk} / {Math.ceil(file.size / chunk)}
            <button disabled={offset + chunk >= file.size} onClick={() => move(offset + chunk)}>Next</button>
        </div>}
    </>
    return <div className='overflow-auto p-4 text-sm'>
        {mode === 'ZIP' && (depth >= 2 ? <p>Archive nesting limit reached</p>
            : !entries ? <p>Opening archive…</p> : <ArchiveTree files={entries} select={select} initialPath={reference?.path}/>)}
        {mode === 'Audio' && <WavePlayer file={file} initialTime={reference?.time}/>}
        {mode === 'Video' && url && <video controls src={url} className='max-h-[65vh] w-full'/>}
        {mode === 'Image' && url && <img src={url} alt={file.name} className='mx-auto max-h-[65vh]'/>}
        {mode === '3D' && <Suspense fallback='Loading model…'><Model onFrame={onFrame} file={file}
            companionFiles={companionFiles} fullscreen={fullscreen}/></Suspense>}
        <button className='mt-4 text-xs text-ui-muted' onClick={() => change('Text')}>View as text</button>
    </div>
}

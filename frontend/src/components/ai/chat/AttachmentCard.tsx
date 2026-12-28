import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Box, Download, FileArchive, FileText, Headphones, X } from 'lucide-react'
import config from '@/config'
import { getCookie } from 'hanasand/cookies'
import { archiveFiles } from '../workbench/archiveReader'
import { PdfPages } from './PdfPages'

const Model = lazy(() => import('./ModelPreview'))
function kind(name: string, mime = '') {
    if (/\.pdf$/i.test(name) || mime === 'application/pdf') return 'PDF'
    if (/\.zip$/i.test(name) || mime === 'application/zip') return 'ZIP'
    if (/\.(mp3|wav|ogg|m4a|flac|aac|opus|weba)$/i.test(name) || mime.startsWith('audio/')) return 'Audio'
    if (/\.(webm|mp4|mov|m4v)$/i.test(name) || mime.startsWith('video/')) return 'Video'
    if (/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name)) return 'Image'
    if (/\.(blend|fbx|obj|stl|glb|gltf|ply|3ds|dae|step|stp|iges|igs|brep|dxf|3mf|3dm|3d|three)$/i.test(name)) return '3D'
    return 'Text'
}

export function AttachmentCard({ id, name, mime }: { id: string, name: string, mime: string }) {
    const type = kind(name, mime)
    const Icon = type === 'ZIP' ? FileArchive : type === 'Audio' ? Headphones : type === '3D' ? Box : FileText
    const card = useRef<HTMLDivElement>(null)
    const [open, show] = useState(false)
    const [visible, load] = useState(false)
    const [file, set] = useState<File>()
    const [failed, fail] = useState(false)
    useEffect(() => {
        if (!['PDF', 'Audio'].includes(type) || !card.current) return
        const observer = new IntersectionObserver(([entry]) => {
            load(entry.isIntersecting)
        }, { rootMargin: '160px' })

        observer.observe(card.current)
        return () => observer.disconnect()
    }, [type])
    const player = useRef<HTMLAudioElement>(null)
    const [playing, setPlaying] = useState(false)
    const needed = visible || open || playing
    useEffect(() => {
        if (!needed || !id) { set(undefined); return }
        fail(false)
        const controller = new AbortController()
        fetch(config.url.cdn + '/files/' + encodeURIComponent(id), {
            headers: { Authorization: 'Bearer ' + getCookie('access_token'), id: String(getCookie('id')) },
            credentials: 'include', cache: 'no-store', signal: controller.signal,
        }).then(async response => {
            if (!response.ok) throw Error()
            const blob = await response.blob()
            if (!controller.signal.aborted) set(new File([blob], name, { type: mime }))
        }).catch(() => { if (!controller.signal.aborted) fail(true) })
        return () => controller.abort()
    }, [needed, id, name, mime])
    useEffect(() => {
        if (!file || type !== 'Audio' || !player.current) return
        const url = URL.createObjectURL(file)
        player.current.src = url
        return () => URL.revokeObjectURL(url)
    }, [file, type])
    const pdf = type === 'PDF'
    const audio = type === 'Audio'
    return <>
        <div ref={card} style={{ borderRadius: 16 }} className={`max-w-full overflow-hidden border border-ui-border bg-ui-canvas
            ${pdf ? 'size-24' : audio ? 'w-72 p-2' : 'w-fit'}`}>
            <button type='button' disabled={!id} title={name} aria-label={'Preview ' + name}
                onClick={() => { player.current?.pause(); show(true) }}
                className={`flex items-center gap-2.5 text-left transition hover:bg-ui-muted/10
                    ${pdf ? 'size-full' : audio ? 'w-full px-2 py-1' : 'max-w-full p-3'}`}>
                {pdf && file ? <PdfPages file={file} small/> : <>
                    <Icon size={18} strokeWidth={1.7} className={type === 'ZIP' ? 'shrink-0 text-amber-400'
                        : audio ? 'shrink-0 text-violet-400' : 'shrink-0 text-teal-400'}/>
                    <span className='min-w-0 whitespace-normal text-xs [overflow-wrap:anywhere]'>
                        {name}
                        {type === 'ZIP' && <span className='mt-0.5 block text-[11px] text-ui-muted'>Browse archive</span>}
                    </span>
                </>}
            </button>
            {audio && (failed ? <span className='text-xs'>Audio unavailable</span> :
                <audio ref={player} aria-label={'Play ' + name} controls preload='metadata'
                    onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
                    className='mt-1 h-10 w-full [color-scheme:dark]'/>)}
        </div>
        {open && <Viewer file={file} name={name} failed={failed} close={() => show(false)}/>}
    </>
}

function Viewer({ file, name, failed, close }: { file?: File, name: string, failed: boolean, close: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [stack, navigate] = useState<File[]>([])
    const current = stack.at(-1) ?? file
    useEffect(() => { dialog.current?.showModal() }, [])
    function download() {
        if (!current) return
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob([current], { type: 'application/octet-stream' }))
        link.download = current.name.split('/').pop() || 'file'
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    }
    return <dialog ref={dialog} onClose={close} aria-label='File preview'
        style={{ borderRadius: 20 }} className='m-auto w-[94vw] max-w-4xl overflow-hidden rounded-2xl border border-ui-border bg-ui-canvas text-inherit backdrop:bg-black/60'>
        <div className='flex max-h-[85dvh] flex-col'>
            <header className='flex shrink-0 items-center gap-4 border-b border-ui-border p-4 text-sm'>
                {!!stack.length && <button aria-label='Back to archive' onClick={() => navigate(stack.slice(0,-1))}><ArrowLeft size={18}/></button>}
                <strong className='flex-1 truncate'>{current?.name ?? name}</strong>
                <button disabled={!current} onClick={download} aria-label='Download file'><Download size={18}/></button>
                <button onClick={close} aria-label='Close preview'><X size={18}/></button>
            </header>
            {current ? <Content key={stack.length} file={current} depth={stack.length} select={item => navigate([...stack, item])}/>
                : <p className='p-6'>{failed ? 'File unavailable' : 'Loading…'}</p>}
        </div>
    </dialog>
}

function Content({ file, depth, select }: { file: File, depth: number, select: (file: File) => void }) {
    const [mode, change] = useState(kind(file.name, file.type))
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
                if (!offset && /\.json$/i.test(file.name) && /"type"\s*:\s*"(Object|BufferGeometry)"/i.test(value)
                    && /"metadata"/.test(value) && !inspected.current) change('3D')
                inspected.current = true
                read(value)
            })
        } else if (['Audio', 'Video', 'Image'].includes(mode)) {
            const formats: Record<string, string> = {
                mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg',
                mp4: 'video/mp4', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
            }
            const type = formats[file.name.split('.').pop()!.toLowerCase()] || file.type
            const src = URL.createObjectURL(new Blob([file], { type: /^(audio|video|image)\//.test(type) ? type : 'application/octet-stream' }))
            setUrl(src)
            return () => URL.revokeObjectURL(src)
        }
        return () => { active = false }
    }, [mode, file, offset])
    if (mode === 'PDF') return <PdfPages file={file}/>
    if (mode === 'Text') return <>
        <pre className='overflow-auto whitespace-pre-wrap break-all p-4 text-xs'>{text}</pre>
        {file.size > chunk && <div className='flex justify-between p-3 text-xs'>
            <button disabled={!offset} onClick={() => move(offset - chunk)}>Previous</button>
            {1 + offset / chunk} / {Math.ceil(file.size / chunk)}
            <button disabled={offset + chunk >= file.size} onClick={() => move(offset + chunk)}>Next</button>
        </div>}
    </>
    return <div className='overflow-auto p-4 text-sm'>
        {mode === 'ZIP' && (depth >= 2 ? 'Archive nesting limit reached' : !entries ? 'Opening archive…' :
            entries.length ? entries.map((entry, i) => <button key={i} onClick={() => select(entry)}
                className='flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-ui-muted/10'>
                <FileText size={16}/><span className='flex-1 truncate'>{entry.name}</span>
                <span className='text-xs text-ui-muted'>{entry.size < 1024 ? entry.size + ' B' : (entry.size / 1024).toFixed(1) + ' KB'}</span>
            </button>) : 'Archive empty, unsupported or over the preview limit')}
        {mode === 'Audio' && url && <audio controls src={url} className='w-full'/>}
        {mode === 'Video' && url && <video controls src={url} className='max-h-[65vh] w-full'/>}
        {mode === 'Image' && url && <img src={url} alt={file.name} className='mx-auto max-h-[65vh]'/>}
        {mode === '3D' && <Suspense fallback='Loading model…'><Model file={file}/></Suspense>}
        <button className='mt-4 text-xs text-ui-muted' onClick={() => change('Text')}>View as text</button>
    </div>
}

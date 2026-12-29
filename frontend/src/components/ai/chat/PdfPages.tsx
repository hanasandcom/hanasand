import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Search, Sun, Minus, Plus, X } from 'lucide-react'

const searchBarClass = [
    'absolute left-1/2 top-3 flex w-[min(90%,28rem)] -translate-x-1/2 items-center gap-2',
    'rounded-2xl border border-ui-border bg-ui-canvas/95 px-3 py-2 text-xs shadow-xl',
].join(' ')
const controlsClass = [
    'absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full',
    'border border-ui-border bg-ui-canvas/95 px-3 py-1 text-xs tabular-nums shadow-lg',
].join(' ')
const paperClass = [
    'relative w-full min-w-0 shrink-0 overflow-hidden rounded-lg bg-white text-black',
    '[html[data-theme=light]_&]:[--pdf-paper:brightness(.9)]',
].join(' ')

export function PdfPages({ file, small = false, storageKey, fullscreen = false, initialPage }: {
    file: File, small?: boolean, storageKey?: string, fullscreen?: boolean, initialPage?: number,
}) {
    const [doc, setDoc] = useState<PDFDocumentProxy>()
    const [original, toggle] = useState(false)
    const [zoom, scale] = useState(1)
    const [error, fail] = useState(false)
    const [searchOpen, setSearchOpen] = useState(false)
    const [query, setQuery] = useState('')
    const [matches, setMatches] = useState<number[]>([])
    const [activeMatch, setActiveMatch] = useState(0)
    const scroll = useRef<HTMLDivElement>(null)

    useEffect(() => {
        let active = true
        let destroy: (() => void) | undefined
        async function open() {
            const pdf = await import('pdfjs-dist')
            pdf.GlobalWorkerOptions.workerSrc = '/chat-pdf.worker.mjs?v=' + pdf.version
            const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, maxImageSize: 16000000 })
            destroy = () => void task.destroy()
            task.onPassword = destroy
            const document = await task.promise
            if (active) setDoc(document)
        }
        open().catch(() => active && fail(true))
        return () => { active = false; destroy?.() }
    }, [file])

    useEffect(() => {
        if (!doc || small || !storageKey || !scroll.current) return
        try { if (!initialPage) scroll.current.scrollTop = Number(sessionStorage.getItem('ai-pdf-scroll:' + storageKey)) || 0 }
        catch { /* Storage may be disabled. */ }
        let timer = 0
        const save = () => {
            window.clearTimeout(timer)
            timer = window.setTimeout(() => {
                try { sessionStorage.setItem('ai-pdf-scroll:' + storageKey, String(scroll.current?.scrollTop || 0)) }
                catch { /* Storage may be disabled. */ }
            }, 180)
        }
        const node = scroll.current
        node.addEventListener('scroll', save, { passive: true })
        return () => { node.removeEventListener('scroll', save); window.clearTimeout(timer) }
    }, [doc, small, storageKey, initialPage])

    useEffect(() => {
        if (!doc || small || !initialPage || initialPage > doc.numPages) return
        // Jump directly. Animating through unloaded sheets changes their heights mid-scroll.
        const target = scroll.current?.querySelector(`[data-pdf-page="${initialPage}"]`)
        target?.scrollIntoView({ behavior: 'instant', block: 'start' })
    }, [doc, initialPage, small])

    useEffect(() => {
        if (!doc || small || !query.trim()) { setMatches([]); setActiveMatch(0); return }
        let active = true
        const timer = window.setTimeout(async () => {
            const found: number[] = []
            for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
                if (!active) return
                const page = await doc.getPage(pageNumber)
                const content = await page.getTextContent()
                const searchable = content.items.map(item => 'str' in item ? item.str : '').join(' ')
                if (searchable.toLocaleLowerCase().includes(query.toLocaleLowerCase())) found.push(pageNumber)
                page.cleanup()
            }
            if (active) { setMatches(found); setActiveMatch(0) }
        }, 180)
        return () => { active = false; window.clearTimeout(timer) }
    }, [doc, query, small])

    useEffect(() => {
        if (!matches.length || !scroll.current) return
        const target = scroll.current.querySelector(`[data-pdf-page="${matches[activeMatch]}"]`)
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, [activeMatch, matches])

    if (error) return <span className='p-2 text-xs'>PDF unavailable</span>
    if (!doc) return <span className='p-2 text-xs'>Loading…</span>
    if (small) return <Sheet doc={doc} number={1} small/>
    return <div className='relative min-h-0'>
        <div ref={scroll} className={`${fullscreen ? 'h-[calc(100dvh-5rem)]' : 'h-[min(72dvh,calc(85dvh-4rem))]'}
            overflow-auto overscroll-contain p-3`}
        tabIndex={0} aria-label='PDF pages'>
            <div className='mx-auto grid grid-cols-1 gap-3 pb-12' style={{ width: zoom * 100 + '%' }}>
                {Array.from({ length: doc.numPages }, (_, i) => <Sheet key={i} doc={doc} number={i + 1}
                    zoom={zoom} original={original} query={query} active={matches[activeMatch] === i + 1}/>) }
            </div>
        </div>
        {searchOpen && <div className={searchBarClass}>
            <Search size={15} className='shrink-0 text-ui-muted'/>
            <input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder='Search this PDF'
                aria-label='Search PDF text' className='min-w-0 flex-1 bg-transparent outline-none'
                onKeyDown={event => {
                    if (event.key === 'Enter' && matches.length) setActiveMatch((activeMatch + 1) % matches.length)
                }}/>
            <span className='shrink-0 tabular-nums text-ui-muted'>
                {query ? matches.length ? `${activeMatch + 1}/${matches.length}` : '0' : ''}
            </span>
            <button aria-label='Next PDF match' disabled={!matches.length}
                onClick={() => setActiveMatch((activeMatch + 1) % matches.length)}>↓</button>
            <button aria-label='Close PDF search' onClick={() => { setSearchOpen(false); setQuery('') }}><X size={14}/></button>
        </div>}
        <div className={controlsClass}>
            <button className='p-1' aria-label='Search PDF' onClick={() => setSearchOpen(true)}><Search size={15}/></button>
            <span className='mx-1 h-4 w-px bg-ui-border'/>
            <button className='p-1' aria-label='Zoom out' disabled={zoom <= .5} onClick={() => scale(zoom - .25)}><Minus size={16}/></button>
            <button onClick={() => scale(1)} aria-label='Fit width'>{zoom * 100}%</button>
            <button className='p-1' aria-label='Zoom in' disabled={zoom >= 3} onClick={() => scale(zoom + .25)}><Plus size={16}/></button>
            <button className='p-1' aria-pressed={original} aria-label='Original paper colors' title='Original paper colors'
                onClick={() => toggle(!original)}><Sun size={16}/></button>
        </div>
    </div>
}

type SheetProps = {
    doc: PDFDocumentProxy, number: number, small?: boolean, original?: boolean,
    zoom?: number, query?: string, active?: boolean,
}
function Sheet({ doc, number, small, original, zoom = 1, query = '', active }: SheetProps) {
    const ref = useRef<HTMLDivElement>(null)
    const [visible, show] = useState(!!small)
    const [ratio, resize] = useState(1 / Math.SQRT2)
    const [error, fail] = useState(false)
    useEffect(() => {
        if (small) return
        const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting), {
            root: ref.current!.parentElement!.parentElement, rootMargin: '600px 0px',
        })
        observer.observe(ref.current!)
        return () => observer.disconnect()
    }, [small])
    useEffect(() => {
        if (!visible) return
        const container = ref.current!
        let activeRender = true
        let cancel: (() => void) | undefined
        const canvas = document.createElement('canvas')
        canvas.setAttribute('aria-label', 'Page ' + number)
        const layer = document.createElement('div')
        layer.className = 'pdfTextLayer'
        doc.getPage(number).then(async page => {
            if (!activeRender) return
            const base = page.getViewport({ scale: 1 })
            const parentWidth = container.parentElement?.clientWidth || container.clientWidth
            const available = small ? Math.max(1, container.clientWidth) : Math.max(1, parentWidth)
            const viewport = page.getViewport({ scale: Math.min(available / base.width, 1.8) })
            resize(viewport.width / viewport.height)
            const ratioDpr = Math.min(window.devicePixelRatio || 1, small ? 1 : 1.5)
            canvas.width = Math.ceil(viewport.width * ratioDpr)
            canvas.height = Math.ceil(viewport.height * ratioDpr)
            canvas.style.width = '100%'
            canvas.style.height = '100%'
            const transform = ratioDpr === 1 ? undefined : [ratioDpr, 0, 0, ratioDpr, 0, 0]
            const render = page.render({ canvas, viewport, transform })
            cancel = () => render.cancel()
            await render.promise
            if (!activeRender) return
            container.replaceChildren(canvas)
            if (!small) {
                const text = await page.getTextContent()
                container.appendChild(layer)
                const { TextLayer } = await import('pdfjs-dist')
                const textLayer = new TextLayer({ textContentSource: text, container: layer, viewport })
                await textLayer.render()
                if (query) textLayer.textDivs.forEach((span, index) => {
                    const hit = textLayer.textContentItemsStr[index]?.toLocaleLowerCase().includes(query.toLocaleLowerCase())
                    span.classList.toggle('pdfTextMatch', Boolean(hit))
                    span.classList.toggle('pdfTextActive', Boolean(hit && active))
                })
            }
            page.cleanup()
        }).catch(() => activeRender && fail(true))
        return () => { activeRender = false; cancel?.(); canvas.remove(); layer.remove() }
    }, [active, doc, number, query, small, visible, zoom])
    return <div ref={ref} data-pdf-page={number}
        style={{ aspectRatio: String(ratio), filter: original ? 'none' : 'var(--pdf-paper, invert(86%) hue-rotate(180deg))' }}
        className={paperClass}>
        {error && <span className='text-xs'>Page {number} unavailable</span>}
    </div>
}

import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Sun, Minus, Plus } from 'lucide-react'

export function PdfPages({ file, small = false }: { file: File, small?: boolean }) {
    const [doc, setDoc] = useState<PDFDocumentProxy>()
    const [original, toggle] = useState(false)
    const [zoom, scale] = useState(1)
    const [error, fail] = useState(false)

    useEffect(() => {
        let active = true
        let destroy: (() => void) | undefined
        async function open() {
            const pdf = await import('pdfjs-dist')
            pdf.GlobalWorkerOptions.workerSrc = '/chat-pdf.worker.mjs?v=' + pdf.version
            const data = await file.arrayBuffer()
            if (!active) return
            const task = pdf.getDocument({ data, isEvalSupported: false, maxImageSize: 16000000 })
            destroy = () => void task.destroy()
            task.onPassword = destroy
            const document = await task.promise
            if (active) setDoc(document)
        }
        open().catch(() => active && fail(true))
        return () => { active = false; destroy?.() }
    }, [file])
    if (error) return <span className='p-2 text-xs'>PDF unavailable</span>
    if (!doc) return <span className='p-2 text-xs'>Loading…</span>
    if (small) return <Sheet doc={doc} number={1} small/>
    return <div className='relative min-h-0'>
        <div className='h-[min(72dvh,calc(85dvh-4rem))] overflow-auto overscroll-contain p-3'
            tabIndex={0} aria-label='PDF pages'>
            <div className='mx-auto grid grid-cols-1 gap-3 pb-12' style={{ width: zoom * 100 + '%' }}>
                {Array.from({ length: doc.numPages }, (_, i) =>
                    <Sheet key={i} doc={doc} number={i + 1} original={original}/>)}
            </div>
        </div>
        <div className='absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full
            border border-ui-border bg-ui-canvas/95 px-3 py-1 text-xs tabular-nums shadow-lg'>
            <button className='p-1' aria-label='Zoom out' disabled={zoom <= .5} onClick={() => scale(zoom - .25)}><Minus size={16}/></button>
            <button onClick={() => scale(1)} aria-label='Fit width'>{zoom * 100}%</button>
            <button className='p-1' aria-label='Zoom in' disabled={zoom >= 3} onClick={() => scale(zoom + .25)}><Plus size={16}/></button>
            <button className='p-1' aria-pressed={original} aria-label='Original paper colors' title='Original paper colors'
                onClick={() => toggle(!original)}><Sun size={16}/></button>
        </div>
    </div>
}

type SheetProps = { doc: PDFDocumentProxy, number: number, small?: boolean, original?: boolean }

// Keep the layout when a distant page releases its canvas.
function Sheet({ doc, number, small, original }: SheetProps) {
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
        let active = true
        let cancel: (() => void) | undefined
        const canvas = document.createElement('canvas')
        canvas.setAttribute('aria-label', 'Page ' + number)
        canvas.style.width = '100%'
        doc.getPage(number).then(async page => {
            if (!active) return
            const size = page.getViewport({ scale: 1 })
            resize(size.width / size.height)
            const viewport = page.getViewport({ scale: (small ? 400 : 2400) / Math.max(size.width, size.height) })
            canvas.width = viewport.width
            canvas.height = viewport.height
            const render = page.render({ canvas, viewport })
            cancel = () => render.cancel()
            await render.promise
            if (active) container.appendChild(canvas)
            page.cleanup()
        }).catch(() => active && fail(true))
        return () => { active = false; cancel?.(); canvas.remove() }
    }, [doc, number, small, visible])
    return <div ref={ref} style={{ aspectRatio: small ? '1' : String(ratio),
        filter: original ? 'none' : 'var(--pdf-paper, invert(86%) hue-rotate(180deg))' }}
    className='w-full min-w-0 shrink-0 overflow-hidden rounded-lg bg-white text-black [html[data-theme=light]_&]:[--pdf-paper:brightness(.9)]'>
        {error && <span className='text-xs'>Page {number} unavailable</span>}
    </div>
}

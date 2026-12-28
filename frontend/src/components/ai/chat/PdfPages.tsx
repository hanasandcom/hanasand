import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'

export function PdfPages({ file, small = false }: { file: File, small?: boolean }) {
    const [doc, setDoc] = useState<PDFDocumentProxy>()
    const [page, turn] = useState(1)
    const [zoom, scale] = useState(1)
    const [error, fail] = useState(false)
    const ref = useRef<HTMLCanvasElement>(null)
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
    useEffect(() => {
        if (!doc) return
        let active = true
        let cancel: (() => void) | undefined
        doc.getPage(page).then(async p => {
            const canvas = ref.current
            if (!active || !canvas) return
            const size = p.getViewport({ scale: 1 })
            const viewport = p.getViewport({ scale: (small ? 540 : 2800) / Math.max(size.width, size.height) })
            canvas.width = viewport.width
            canvas.height = viewport.height
            const render = p.render({ canvas, viewport })
            cancel = () => render.cancel()
            await render.promise
            p.cleanup()
        }).catch(() => active && fail(true))
        return () => { active = false; cancel?.() }
    }, [doc, page, small])
    if (error) return <span className='p-4 text-xs'>PDF preview unavailable</span>
    return <div className={small ? 'h-36 overflow-hidden' : 'flex min-h-0 flex-1 flex-col'}>
        {!small && doc && <div className='flex items-center justify-center gap-3 py-2 text-xs tabular-nums'>
            <button aria-label='Previous page' disabled={page === 1} onClick={() => turn(page - 1)}><ChevronLeft size={18}/></button>
            {page} / {doc.numPages}
            <button aria-label='Next page' disabled={page === doc.numPages} onClick={() => turn(page + 1)}><ChevronRight size={18}/></button>
            <button aria-label='Zoom out' disabled={zoom <= .5} onClick={() => scale(zoom - .25)}><Minus size={16}/></button>
            <button aria-label='Zoom in' disabled={zoom >= 3} onClick={() => scale(zoom + .25)}><Plus size={16}/></button>
        </div>}
        <div key={page} className={small ? '' : 'overflow-auto bg-black/20 p-2'}>
            <canvas ref={ref} aria-label={'Page ' + page} className='mx-auto block max-w-none' style={{ width: zoom * 100 + '%' }}/>
        </div>
    </div>
}

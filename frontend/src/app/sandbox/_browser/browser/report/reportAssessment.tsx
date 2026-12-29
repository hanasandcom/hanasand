import { useRef } from 'react'
import { X } from 'lucide-react'
import { browserApiBase } from '../browserSetup'
import type { BrowserReport } from './reportTypes'

export function screenshot(image?: string|null) {
    if (!image) return
    if (/^data:image\/(jpeg|png|webp);base64,/i.test(image)) return image
    const mime=image.startsWith('/9j/')?'jpeg':image.startsWith('iVBOR')?'png':image.startsWith('UklGR')?'webp':''
    return mime ? 'data:image/'+mime+';base64,'+image : undefined
}

export function SitePreview({report}: {report: BrowserReport}) {
    const dialog=useRef<HTMLDialogElement>(null)
    const capture=report.captures?.filter(c=>c.kind!=='tool' && !c.frameQuality?.looksBlank && c.image).at(-1)
    const src=screenshot(capture?.image)
    if(!src) return null
    return <>
        <button type='button' className='float-right ml-4 mb-3 w-[41%] max-w-64 overflow-hidden rounded-xl ring-1 ring-ui-border hover:ring-ui-muted'
            aria-label='View captured site' onClick={()=>dialog.current?.showModal()}>
            <img src={src} alt='' className='aspect-[2/1] w-full object-cover object-top'/>
        </button>
        <dialog ref={dialog} className='m-auto max-h-[95dvh] max-w-[95vw] rounded-xl bg-ui-panel text-ui-text backdrop:bg-black/70'>
            <button type='button' aria-label='Close screenshot' className='absolute right-2 top-2 rounded-full bg-ui-panel p-2' onClick={()=>dialog.current?.close()}><X size={16}/></button>
            <img src={src} alt='Captured site' className='max-h-[94dvh] max-w-full object-contain'/>
        </dialog>
    </>
}

export function missingVerdict(report: BrowserReport) {
    return !report.analystReport?.verdict?.trim() || /^(?:verdict unavailable|unknown|no verdict recorded|unavailable)$/i.test(report.analystReport.verdict.trim())
}

export async function loadAssessment(report: BrowserReport, endpoint: string, runId: string, signal: AbortSignal) {
    const id=report.runId||runId
    if(!id || report.assessment || !missingVerdict(report)) return report
    const query=new URL(endpoint,location.href).search
    const response=await fetch(browserApiBase+'/browser/runs/'+encodeURIComponent(id)+'/verdict'+query,{method:'POST', credentials:'include',signal})
    if(!response.ok) throw Error('Assessment unavailable')
    return {...report,assessment:(await response.json()).text as string}
}

import {SourceDisclosure} from './CapturedSource'
import {ReportPanel} from './ReportComponents'
import {screenshot} from './reportAssessment'
import type {BrowserReport} from './reportTypes'

export function ReportPictures({report}: {report: BrowserReport}){
    const pictures=(report.captures||[]).filter(c=>c.image)
    return <ReportPanel title='Screenshots' count={pictures.length}>
        <div className='grid gap-3 sm:grid-cols-2'>
            {pictures.map(capture => (
                <article key={`${capture.kind}-${capture.capturedAt}-${capture.url}`} className='grid gap-2 rounded-md border border-ui-border bg-ui-raised p-3'>
                    <div className='min-w-0'>
                        <p className='text-sm font-semibold'>{capture.reason === 'domcontentloaded' ? 'Screenshot' : capture.label || capture.kind || 'Screenshot'}</p>
                        <p className='truncate font-mono text-xs text-ui-muted'>{capture.url || capture.title || ''}</p>
                    </div>
                    {capture.image ? <img src={screenshot(capture.image)} alt={`${capture.label || 'Browser'} screenshot`} className='max-h-64 w-full rounded border border-ui-border object-contain' /> : null}
                    {capture.frameQuality ? <p className={`text-xs font-semibold ${capture.frameQuality.looksBlank ? 'text-ui-text' : 'text-ui-success'}`}>{capture.frameQuality.looksBlank ? 'Blank-looking frame' : 'Rendered frame'} · {capture.frameQuality.visibleTextLength || 0} chars · {capture.frameQuality.elementCount || 0} elements</p> : null}
                    {capture.evidence?.textExcerpt ? <details><summary className='cursor-pointer text-xs'>Page text</summary><pre className='mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-all text-xs'>{capture.evidence.textExcerpt}</pre></details> : null}
                    {capture.evidence?.sourceCode ? <SourceDisclosure html={capture.evidence.sourceCode}/> : null}
                    <p className='text-xs text-ui-muted'>{capture.capturedAt || ''}{capture.reason ? ` · ${capture.reason}` : ''}</p>
                </article>
            ))}
        </div>
    </ReportPanel>
}

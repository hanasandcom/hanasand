'use client'

import { SitePreview, loadAssessment, missingVerdict, screenshot } from './reportAssessment'
import { ReportLoading } from './ReportLoading'
import SiteNetworkDetails from '../SiteNetworkDetails'
import Link from 'next/link'
import {ArrowLeft,RotateCw,Zap,ShieldAlert,ShieldQuestion,Shield,Clock3} from 'lucide-react'
import { ReportChat, AskReport, SavedFindings } from './ReportChat'
import { SourceDisclosure } from './CapturedSource'
import { ReportEvidence } from './ReportEvidence'
import { RunStatus, VerdictText, consoleLines } from './ReportIdentity'
import BrowserHistory from '../BrowserHistory'
import { virusTotalVendorLabel } from '../browserProviderData'
import { hasSuspiciousFindings, reportMarkdown } from './presentation'
import { useEffect, useMemo, useState } from 'react'
import { browserApiBase } from '../browserSetup'
import type { BrowserReport } from './reportTypes'
import { reportUrlTimeline, reportResourceUrls, reportIndicators, reportThreatAssociations, scriptIndicatorList } from './reportData'
import { networkRows, NetworkCards, ReportExport, ReportList, ReportPanel, ReportStatistics } from './ReportComponents'

export default function BrowserReportPageClient({ runId = '', token = '', resultId, clientId, onRerun, initialRun = '' }: { initialRun?: string; runId?: string; token?: string; resultId?: string; clientId?: string; onRerun?: (target: string, quick?: boolean) => void }) {
    const [report, setReport] = useState<BrowserReport | null>(null)
    const [error, setError] = useState('')
    const [selectedRun, setSelectedRun] = useState(initialRun)
    const endpoint = useMemo(() => resultId
        ? clientId ? `${browserApiBase}/browser/results/${encodeURIComponent(resultId)}?clientId=${encodeURIComponent(clientId)}${selectedRun ? `&run=${encodeURIComponent(selectedRun)}` : ''}` : ''
        : runId ? `${browserApiBase}/browser/runs/${encodeURIComponent(runId)}/report?token=${encodeURIComponent(token || runId)}` : '', [runId, token, resultId, clientId, selectedRun])

    useEffect(() => {
        if (!endpoint) {
            if (resultId) return
            setError('Missing report token.')
            return
        }
        const controller = new AbortController()
        setError('')
        setReport(null)
        fetch(endpoint, { cache: 'no-store', credentials: 'include', signal: controller.signal })
            .then(async response => {
                if (!response.ok) throw new Error('Report not found.')
                return await response.json() as BrowserReport
            })
            .then(async value=>{
                setReport(value)
                const updated=await loadAssessment(value,endpoint,runId,controller.signal).catch(()=>({...value,assessment:'Assessment unavailable. Reopen to retry.'}))
                if(!controller.signal.aborted) setReport(updated)
            })
            .catch(error => { if (error.name !== 'AbortError') setError(error instanceof Error ? error.message : 'Failed to load report.') })
        return () => controller.abort()
    }, [endpoint, resultId, runId])

    if (error) {
        return <main className='min-h-app-viewport bg-ui-canvas p-6 text-ui-text'><div className='mx-auto max-w-3xl rounded-lg border border-ui-border bg-ui-panel p-6'>{error}</div></main>
    }

    if (!report) return <ReportLoading/>

    const analystReport = report.analystReport || {}
    const summary = report.analystSummary || {}
    const suspicious = hasSuspiciousFindings(report)
    const actions = suspicious ? analystReport.recommendedActions || [] : []
    const threatContext = reportThreatAssociations(report)
    const networkRequests = [...(report.captures || []).filter(capture => capture.kind !== 'tool').flatMap(capture => capture.networkSummary?.recentRequests || []), ...(analystReport.networkEvidence?.recentRequests || [])]
    const markdown = reportMarkdown(analystReport.markdown || `# Browser report\n\n${report.target || ''}\n\n${summary.narrative || ''}\n\n## Network\n${networkRequests.map(request => [request.method, request.status, request.url].filter(Boolean).join(' ')).join('\n')}`, suspicious)

    const timeline = reportUrlTimeline(report)
    const pictures = (report.captures || []).filter(capture => capture.image)
    const providers = (analystReport.providerReports || []).filter(provider => !/webcrack/i.test(provider.tool || '') || provider.deobfuscatedCode || provider.status === 'Provider error')
    const verdict = missingVerdict(report) ? report.assessment : analystReport.verdict?.trim()
    const VerdictIcon = suspicious ? ShieldAlert : !verdict || /unavailable|unknown/i.test(verdict) ? ShieldQuestion : Shield
    const target = report.target || report.finalUrl || 'Saved run'
    const logs = consoleLines(report)
    const heading = target.replace(/^https?:\/\//i,'').replace(/\/$/,'')
    const exported = report.exportedAt && new Date(report.exportedAt)
    const action = 'grid size-9 place-items-center rounded-full text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'
    const resources = reportResourceUrls(report)
    return (
        <ReportChat id={report.runId||runId} client={clientId} key={report.runId||runId}>
            <main className='min-h-full bg-ui-canvas px-4 py-6 text-ui-text sm:px-6 sm:py-10'>
                <section className='mx-auto w-full max-w-2xl'>
                    <header>
                        <div className='-mx-2 flex flex-wrap items-center justify-between gap-1'>
                            <Link href='/sandbox' aria-label='Back to sandbox' className='flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-ui-muted hover:bg-ui-raised hover:text-ui-text'><ArrowLeft className='size-4'/>Sandbox</Link>
                            <div className='flex items-center'>
                                <ReportStatistics metrics={{ ...report.status?.metrics, event: report.status?.metrics?.event || report.status?.run, capacity: report.status?.capacity }} />
                                {clientId && <BrowserHistory clientId={clientId} />}
                                {onRerun && report.target && <>
                                    <button type='button' className={action} title='Quick run' aria-label='Quick run' onClick={() => onRerun(report.target!,true)}><Zap className='size-[18px]'/></button>
                                    <button type='button' className={action} title='Run again' aria-label='Run again' onClick={() => onRerun(report.target!)}><RotateCw className='size-[18px]'/></button>
                                </>}
                                <ReportExport report={report} markdown={markdown} />
                            </div>
                        </div>
                        {report.runs && report.runs.length > 1 ? <label className='mt-3 flex flex-wrap items-center gap-2 text-sm'>Run<select aria-label='Saved run' className='rounded-md border border-ui-border bg-ui-canvas p-2' value={report.runId} onChange={event => setSelectedRun(event.target.value)}>{report.runs.map(run => <option key={run.id} value={run.id}>{new Date(run.startedAt).toLocaleString()} · {run.status}</option>)}</select></label> : null}
                        <SitePreview report={report}/>
                        <div className='mt-7 flex flex-wrap items-center gap-2'>
                            <h1 title={target} className='min-w-0 text-3xl font-semibold tracking-tight [overflow-wrap:anywhere]'>{heading}</h1>
                            <RunStatus run={report.status?.run} />
                            <SiteNetworkDetails site={report.siteNetwork} />
                        </div>
                        {report.finalUrl && report.finalUrl !== target && <p className='mt-2 text-sm text-ui-muted [overflow-wrap:anywhere]'>Redirected to {report.finalUrl}</p>}
                        <div className='mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ui-muted'>
                            {exported && Number.isFinite(exported.getTime()) && <time className='inline-flex items-center gap-1.5' dateTime={report.exportedAt} title={'Exported '+exported.toLocaleString()}><Clock3 className='size-3.5'/>{exported.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</time>}
                            {report.status?.connection && <span>{report.status.connection}</span>}
                        </div>
                    </header>
                    <section aria-label='Summary' className='my-6'>
                        <h2 className={'flex items-start gap-2 text-sm leading-6 font-medium '+(suspicious?'text-ui-warning':'text-ui-text')}>
                            <VerdictIcon className='mt-[3px] size-[18px] shrink-0'/>
                            {suspicious && (!verdict || /^Review required/i.test(verdict)) ? 'Suspicious activity observed' : verdict ? <VerdictText report={report} text={verdict}/> : 'Reviewing evidence…'}
                        </h2>
                        {summary.narrative && <p className='mt-2 text-sm leading-6 text-ui-muted [overflow-wrap:anywhere]'>{summary.narrative}</p>}
                        {!!providers.length && <div className='mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ui-muted'>
                            {providers.map((provider,i)=><span key={i}>{provider.tool || 'Provider'} · {provider.error ? 'Check failed' : provider.verdict || provider.status || 'No result'}</span>)}
                        </div>}
                    </section>
                    <SavedFindings/>
                    <AskReport/>
                    <section className='clear-both grid min-w-0 gap-0'>
                        <div className='grid min-w-0'>
                            <ReportPanel title='URL timeline' count={timeline.length}>
                                <ReportList items={timeline.map(item => [
                                    item.capturedAt || '',
                                    item.reason || 'capture',
                                    item.url || '',
                                    item.title || '',
                                ].filter(Boolean).join(' · '))} empty='No URL timeline saved.' />
                            </ReportPanel>
                            <ReportPanel title='Providers' count={providers.length}>
                                <div className='grid gap-2'>
                                    {providers.map(provider => provider.deobfuscatedCode ? (
                                        <div key={`${provider.tool}-${provider.url}`}><h2 className='mb-2 text-sm font-semibold'>{provider.tool}</h2><pre className='max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-md border border-ui-border bg-ui-canvas p-3 font-mono text-xs'>{provider.deobfuscatedCode}</pre></div>
                                    ) : (
                                        <div key={`${provider.tool}-${provider.url}`} className='rounded-md border border-ui-border bg-ui-raised p-3 text-sm'>
                                            <p className='font-semibold'>{provider.tool || 'Provider'} · {provider.status || 'unknown'}</p>
                                            <p className='mt-1 text-xs text-ui-muted'>{provider.verdict || 'No parsed verdict'}{provider.vendorFlagged !== undefined ? ` · ${virusTotalVendorLabel(provider)} vendors` : ''}{provider.alertCount !== undefined ? ` · ${provider.alertCount} alerts` : ''}{provider.screenshotCaptured ? ' · screenshot captured' : ''}</p>
                                            {provider.url ? <p className='mt-1 truncate font-mono text-xs text-ui-muted'>{provider.url}</p> : null}
                                            {provider.error ? <p className='mt-2 text-xs text-ui-text'>{provider.error}</p> : null}
                                            {provider.communityComments?.length ? <div className='mt-2 grid gap-1'>{provider.communityComments.map((comment, index) => <blockquote key={`${index}-${comment}`} className='rounded-md border border-ui-border bg-ui-canvas px-2 py-1.5 text-xs leading-5'>{comment}</blockquote>)}</div> : null}
                                            {!provider.communityComments?.length && provider.communitySummary ? <p className='mt-2 text-xs leading-5 text-ui-muted'>Provider summary: {provider.communitySummary}</p> : null}
                                            {provider.threatAssociations?.length ? <p className='mt-2 text-xs text-ui-warning'>{provider.threatAssociations.slice(0, 4).map(item => [item.name, item.confidence ? `${item.confidence} confidence` : '', item.source].filter(Boolean).join(' · ')).join('\n')}</p> : null}
                                            {provider.signals?.length ? <pre className='mt-2 max-h-28 overflow-auto whitespace-pre-wrap rounded-md border border-ui-border bg-ui-canvas p-2 font-mono text-xs text-ui-text'>{provider.signals.slice(0, 12).join('\n')}</pre> : null}
                                        </div>
                                    ))}
                                </div>
                            </ReportPanel>
                            <ReportPanel title='Screenshots' count={pictures.length}>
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
                                {!(report.captures || []).some(capture => capture.image) ? <p className='text-sm text-ui-muted'>No screenshots saved.</p> : null}
                            </ReportPanel>
                            <ReportPanel title='Network evidence' count={networkRows(networkRequests, resources).length}>
                                <NetworkCards requests={networkRequests} urls={resources} complete={typeof analystReport.networkEvidence?.requests === 'number' && analystReport.networkEvidence.requests <= new Set(networkRequests.map(request => request.url)).size} />
                            </ReportPanel>
                            <ReportEvidence report={report} logs={logs} requests={networkRows(networkRequests, [])}/>

                            <ReportPanel title='Script artifacts' count={analystReport.scriptArtifacts?.length || 0}>
                                <ReportList items={(analystReport.scriptArtifacts || []).map(script => [
                                    script.assessment || 'script',
                                    script.scriptId || script.source || 'sample',
                                    script.sha256 ? `sha256 ${script.sha256}` : '',
                                    script.summary || '',
                                    ...scriptIndicatorList(script).slice(0, 6),
                                ].filter(Boolean).join(' · '))} empty='No script artifacts saved.' />
                            </ReportPanel>

                            {actions.length ? <ReportPanel title='Actions'>
                                <ReportList items={actions} empty='' />
                            </ReportPanel> : null}
                            {threatContext.length ? <ReportPanel title='Threat context'>
                                <ReportList items={threatContext.map(item => [
                                    item.name || 'Threat association',
                                    item.category || 'context',
                                    item.confidence ? `${item.confidence} confidence` : '',
                                    item.source ? item.source.replace(/_/g, ' ') : '',
                                    item.evidence || '',
                                ].filter(Boolean).join(' · '))} empty='' />
                            </ReportPanel> : null}
                            {reportIndicators(report).length > 0 ? <ReportPanel title='Indicators'>
                                <pre className='max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-md border border-ui-border bg-ui-canvas p-3 text-xs text-ui-text'>{reportIndicators(report).join('\n')}</pre>
                            </ReportPanel> : null}
                        </div>
                    </section>
                </section>
            </main>
        </ReportChat>
    )
}

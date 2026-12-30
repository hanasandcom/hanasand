import Link from 'next/link'
import {investigationDomain} from '@/components/ti/investigation'
import {findReports,sitePath,type Hit} from '../reportSearch'
import { useEffect, useRef, useState } from 'react'
import { Sparkles, X, Zap } from 'lucide-react'
import { browserApiBase } from '../browserSetup'

type Result = {refreshing?: boolean;
    country?: string; host?: string; summary: string; ai?: boolean;
    ip?: string; network?: string; prefix?: string; reverseName?: string; owner?: string}

export function useQuickLookup(target: string, analyze: () => void) {
    const [saved,setSaved]=useState<Hit>()
    const [result, setResult] = useState<Result>()
    const request = useRef<AbortController | null>(null)
    function close() {
        request.current?.abort()
        setSaved(undefined)
        setResult(undefined)
    }
    useEffect(() => {
        setSaved(undefined)
        setResult(undefined)
        return () => request.current?.abort()
    }, [target])
    async function lookup() {
        close()
        const controller = new AbortController()
        request.current = controller
        setResult({summary: 'Looking up network records…'})
        try {
            const input = target.trim()
            const host = /^[a-f\d:]+$/i.test(input) && input.includes(':') ? input :
                new URL(input.includes('://') ? input : 'https://' + input).hostname
            if(investigationDomain(host))void findReports({site:host},controller.signal).then(page=>{
                if(!controller.signal.aborted)setSaved(page.runs.find(r=>
                    r.verdict&&!/^(unknown|unavailable|verdict unavailable)$/i.test(r.verdict)))
            }).catch(()=>{})
            const response = await fetch(browserApiBase + '/browser/lookup', {
                method: 'POST', headers: {Accept:'application/x-ndjson','Content-Type':'application/json'},
                body: JSON.stringify({target: host}), signal: controller.signal,
            })
            if (response.ok && response.body && response.headers.get('content-type')?.includes('ndjson')) {
                const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
                let pending = ''
                while (!controller.signal.aborted) {
                    const {value,done} = await reader.read()
                    if (controller.signal.aborted) return
                    pending += value || ''
                    const lines = pending.split('\n')
                    pending = done ? '' : lines.pop() || ''
                    for (const line of lines) if (line.trim()) setResult(JSON.parse(line))
                    if (done) return
                }
                return
            }
            const data = await response.json()
            if (!controller.signal.aborted) setResult(response.ok ? data : {summary: data.error || 'Lookup failed. Try again.'})
        } catch (error) {
            if (!controller.signal.aborted) setResult({summary: error instanceof TypeError && /URL/i.test(error.message) ? 'Enter a public domain or IP address.' : 'Lookup unavailable. Try again.'})
        }
    }
    const reason = result?.host?.split('.').some(label=>label.startsWith('xn--'))
        ? 'Internationalized domain. Check the spelling for lookalike characters.'
        : /\.(?:exe|msi|ps1|scr|bat|vbs|hta)(?:[?#]|$)/i.test(target.split(/[?#]/)[0]) ? 'The address points to a script or installer.' : ''
    return {
        button: <button type='button' aria-label='Quick lookup' title='Quick lookup · DNS and network summary only' disabled={!target.trim()} onClick={lookup} className='grid size-9 shrink-0 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text disabled:opacity-50'><Zap className='size-4' /></button>,
        panel: result && <section role='status' className='flex items-start gap-3 rounded-xl bg-ui-panel p-4 text-sm'>
            {result.ai ? <Sparkles className='mt-0.5 size-4 shrink-0' /> : <Zap className='mt-0.5 size-4 shrink-0 text-ui-muted' />}
            <div className='min-w-0 flex-1 [overflow-wrap:anywhere]'>
                <h2 className='mb-1 font-semibold'>{result.host || 'Quick lookup'}</h2>
                {saved&&<Link href={sitePath(saved.host)} className='mb-3 block hover:underline'>
                    <span className='block text-xs text-ui-muted'>Last verdict · {new Date(saved.startedAt).toLocaleString()} ↗</span>
                    {saved.verdict}
                </Link>}
                {result.refreshing&&<span className='text-xs text-ui-muted'>Updating…</span>}
                <p>{result.summary}</p>
                <div className='mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ui-muted empty:hidden'>
                    {[result.ip !== result.host && result.ip,result.network,result.prefix,result.reverseName,result.owner,result.country && 'Registered in ' + result.country].map((v,i)=>v && <span key={i}>{v}</span>)}
                </div>
                {reason && result?.network && <div className='mt-3 text-xs'>{reason} <button type='button' onClick={analyze} className='font-semibold underline underline-offset-4'>Run full analysis</button></div>}
            </div>
            <button type='button' aria-label='Dismiss lookup' onClick={close}><X className='size-4' /></button>
        </section>,
    }
}

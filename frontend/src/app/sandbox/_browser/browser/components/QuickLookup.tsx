import { useEffect, useRef, useState } from 'react'
import { Sparkles, X, Zap } from 'lucide-react'
import { browserApiBase } from '../browserSetup'

type Result = {host?: string; summary: string; ai?: boolean; ip?: string; network?: string; prefix?: string; reverseName?: string; owner?: string}

export function useQuickLookup(target: string) {
    const [result, setResult] = useState<Result>()
    const request = useRef<AbortController | null>(null)
    function close() {
        request.current?.abort()
        setResult(undefined)
    }
    useEffect(() => {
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
            const response = await fetch(browserApiBase + '/browser/lookup', {
                method: 'POST', headers: {'Content-Type':'application/json'},
                body: JSON.stringify({target: host}), signal: controller.signal,
            })
            const data = await response.json()
            if (!controller.signal.aborted) setResult(response.ok ? data : {summary: data.error || 'Lookup failed. Try again.'})
        } catch (error) {
            if (!controller.signal.aborted) setResult({summary: error instanceof TypeError && /URL/i.test(error.message) ? 'Enter a public domain or IP address.' : 'Lookup unavailable. Try again.'})
        }
    }
    return {
        button: <button type='button' aria-label='Quick lookup' title='Quick lookup · DNS and network summary only' disabled={!target.trim()} onClick={lookup} className='grid size-9 shrink-0 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text disabled:opacity-50'><Zap className='size-4' /></button>,
        panel: result && <section role='status' className='flex items-start gap-3 rounded-xl bg-ui-panel p-4 text-sm'>
            {result.ai ? <Sparkles className='mt-0.5 size-4 shrink-0' /> : <Zap className='mt-0.5 size-4 shrink-0 text-ui-muted' />}
            <div className='min-w-0 flex-1 [overflow-wrap:anywhere]'>
                <h2 className='mb-1 font-semibold'>{result.host || 'Quick lookup'}</h2>
                <p>{result.summary}</p>
                <div className='mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ui-muted empty:hidden'>
                    {[result.ip !== result.host && result.ip,result.network,result.prefix,result.reverseName,result.ai && result.owner].map((v,i)=>v && <span key={i}>{v}</span>)}
                </div>
            </div>
            <button type='button' aria-label='Dismiss lookup' onClick={close}><X className='size-4' /></button>
        </section>,
    }
}

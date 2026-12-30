import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createAutomation, fetchAutomation, fetchAutomations, runAutomationNow, type AgentAutomation } from '@/utils/automations/client'
import { defaultAutomationDraft } from '../automation/automationDraft'
import { matchingCheck, type Operation } from './operations'

export default function ServiceWatch({ target }: { target: Operation }) {
    const [check, setCheck] = useState<AgentAutomation>()
    const [interval, setIntervalMinutes] = useState(15)
    const [pending, setPending] = useState(true)
    const [message, setMessage] = useState('')
    const [ready, setReady] = useState(false)
    useEffect(() => {
        let active = true
        fetchAutomations('personal').then(({ automations }) => {
            if (!active) return
            setCheck(matchingCheck(automations, target.endpoint))
            setReady(true)
        }).catch(() => {
            if (active) setMessage('Could not check existing monitors. Open health checks to retry.')
        }).finally(() => { if (active) setPending(false) })
        return () => { active = false }
    }, [target.endpoint])

    const monitorId = check?.id
    useEffect(() => {
        if (!monitorId) return
        let active = true
        let running = false
        const refresh = async () => {
            if (document.hidden || running) return
            running = true
            try {
                const { automation } = await fetchAutomation(monitorId)
                if (!active) return
                const match = matchingCheck([automation], target.endpoint)
                setCheck(match)
                setMessage(match ? '' : 'Monitor settings changed. Review the endpoint before scheduling again.')
            } catch {
                if (active) setMessage('Could not refresh this result. Open history for the latest check.')
            } finally { running = false }
        }
        const timer = window.setInterval(refresh, 30000)
        document.addEventListener('visibilitychange', refresh)
        return () => {
            active = false
            window.clearInterval(timer)
            document.removeEventListener('visibilitychange', refresh)
        }
    }, [monitorId, target.endpoint])

    async function submit() {
        if (pending || !ready) return
        setPending(true)
        setMessage('')
        try {
            if (check) {
                const result = await runAutomationNow(check.id)
                setMessage(result.ok ? 'Check requested. Open its history for the result.' : 'Check failed. Review its history.')
                return
            }
            const current = matchingCheck((await fetchAutomations('personal')).automations, target.endpoint)
            if (current) return setCheck(current)
            const { automation } = await createAutomation({
                ...defaultAutomationDraft(), targetUrl: target.endpoint, followRedirects: false,
                name: 'Health · ' + target.serviceName, intervalMinutes: interval, notifyOn: 'never',
                prompt: 'Check availability for ' + target.serviceName + ' on ' + target.vmName + '.',
            })
            setCheck(automation)
        } catch {
            setMessage('Could not confirm the request. Check monitor history before retrying.')
        } finally { setPending(false) }
    }

    return <div className='grid gap-2 border-t border-ui-border pt-3 text-xs'>
        <p className='wrap-anywhere'>HTTPS check · {target.endpoint}</p>
        {pending && <p role='status'>Checking…</p>}
        {ready && (check ? <p>Every {check.intervalMinutes} min · Last result {check.lastStatus || 'pending'}
            {check.lastCompletedAt && ' · ' + new Date(check.lastCompletedAt).toLocaleString()}</p> : <>
            <label>Check every <select className='rounded bg-ui-panel p-2' value={interval}
                disabled={pending} onChange={event => setIntervalMinutes(Number(event.target.value))}>
                {[5, 15, 60].map(n => <option key={n} value={n}>{n} min</option>)}
            </select></label>
            <p>Runs in the background until paused. No external notifications. Only monitor endpoints you control.</p>
        </>)}
        <div className='flex flex-wrap items-center gap-4'>
            {ready && <button type='button' disabled={pending} className='rounded-lg bg-ui-raised p-2 font-semibold' onClick={submit}>
                {check ? 'Run check now' : 'Start recurring check'}
            </button>}
            <Link className='underline' href={check ? '/automation/health?monitor=' + encodeURIComponent(check.id) : '/automation/health'}>
                {check ? 'History and settings' : 'Health checks'}
            </Link>
        </div>
        {message && <p role='status'>{message}</p>}
    </div>
}

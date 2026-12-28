'use client'

import { useState } from 'react'
import { getPowerImpact, requestHostPower } from '@/utils/sshKeys'

export function HostPowerPreview({ data }: { data?: Record<string, unknown> }) {
    const [busy, setBusy] = useState(false)
    const [sent, setSent] = useState(false)
    const [notice, setNotice] = useState('')
    const host = data?.host && typeof data.host === 'object' ? (data.host as Record<string, unknown>).id : null
    const action = data?.action
    if (!data || typeof data.confirmationRequired !== 'boolean' || (host !== 'ovh' && host !== 'inspur')
        || (action !== 'poweroff' && action !== 'reboot')) return null
    const { runningVmCount, unverifiedVmCount } = data
    if (typeof runningVmCount !== 'number' || typeof unverifiedVmCount !== 'number'
        || ![runningVmCount, unverifiedVmCount].every(n => Number.isSafeInteger(n) && n >= 0)) return null
    const name = host === 'inspur' ? 'Inspur' : 'OVH'
    const verb = action === 'reboot' ? 'Reboot' : 'Power off'
    const review = async () => {
        if (busy || sent) return
        setBusy(true)
        setNotice('')
        try {
            const impact = await getPowerImpact(host)
            if (impact.displayName !== name) throw new Error('Host identity changed. Refresh the preview.')
            if (impact.unverifiedVmCount) throw new Error('Unable to verify all VMs. No action was sent.')
            let typed: string | undefined
            if (impact.runningVmCount || impact.runningServiceCount) {
                const summary = impact.runningVmCount + ' running VMs and ' + impact.runningServiceCount + ' running services.'
                const input = window.prompt(verb + ' ' + name + '? ' + summary + '\nType ' + name + ' to continue.')
                if (input === null) return
                if (input !== name) throw new Error('Host name did not match. No action was sent.')
                if (!window.confirm(verb + ' ' + name + ' now? Production services may go offline. ' + summary)) return
                typed = input
            }
            await requestHostPower(host, action, typed, impact)
            setSent(true)
            setNotice(verb + ' requested for ' + name + '.')
        } catch (error) {
            setNotice(error instanceof Error && !(error instanceof TypeError)
                ? error.message : 'The host did not confirm the power request. Its power state is unknown.')
        } finally {
            setBusy(false)
        }
    }
    return <section className='mt-3 rounded-xl border border-ui-border bg-ui-raised p-4 text-sm'>
        <h3 className='font-semibold'>{verb} {name}</h3>
        <p className='my-2 text-ui-muted'>
            {runningVmCount} running VMs · {unverifiedVmCount} unverified VMs
            {typeof data.runningServiceCount === 'number' && <> · {data.runningServiceCount} running services</>}
        </p>
        <p className='mb-3 text-ui-muted'>If the host is idle, this action runs immediately.</p>
        <button type='button' disabled={busy || sent} onClick={review}
            className='rounded-lg border border-ui-border px-3 py-2 font-medium text-ui-danger disabled:opacity-60'>
            {busy ? 'Checking…' : sent ? 'Requested' : verb + ' ' + name}
        </button>
        {notice && <p role='status' className='mt-2'>{notice}</p>}
    </section>
}

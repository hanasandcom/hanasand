'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { supplierBrief } from './brief'

export default function Briefing({ text }: { text: string }) {
    const { organizationId, organizationName, switching } = useWorkspace()
    return <Panel key={organizationId} text={text} organizationId={switching ? '' : organizationId} name={organizationName} />
}

function Panel({ text, organizationId, name }: { text: string, organizationId: string, name: string }) {
    const [supplier, setSupplier] = useState('')
    const [state, setState] = useState('idle')
    const privateText = organizationId && supplier ? name + '\n' + supplier : ''
    async function load() {
        setState('loading')
        try {
            const params = new URLSearchParams({ organizationId })
            const res = await fetch('/api/findings/alerts?' + params, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
            if (!res.ok) throw new Error('Unavailable')
            setSupplier(supplierBrief((await res.json()).alerts, Date.now()))
            setState('idle')
        } catch {
            setState('failed')
        }
    }
    return <section>
        <h2>Executive briefing</h2>
        {text && <p className='whitespace-pre-line'>{text}</p>}
        {privateText && <p className='whitespace-pre-line wrap-break-word'>{privateText}</p>}
        {state === 'failed' && <p role='alert'>Supplier findings unavailable. Check your organization access and try again.</p>}
        <div className='flex flex-wrap gap-4'>
            {organizationId ? <button className='underline' disabled={state === 'loading'}
                onClick={privateText ? () => setSupplier('') : load}>
                {privateText ? 'Remove supplier signals' : state === 'loading' ? 'Loading…' : 'Include supplier signals for ' + name}
            </button> : <Link href='/organizations'>Choose an organization for supplier signals</Link>}
            {(text || privateText) && <a download='hanasand-briefing.txt'
                href={'data:text/plain;charset=utf-8,' + encodeURIComponent([text, privateText].filter(Boolean).join('\n\n'))}>
                {privateText ? 'Download confidential briefing' : 'Download public briefing'}
            </a>}
        </div>
        <details className='mt-4'>
            <summary className='cursor-pointer'>Schedule a briefing by email</summary>
            <p>Ask your operator to preview the organization digest with
                <code>python3 scripts/executive-digest/digest.py --days 7 --briefing</code>
                and schedule delivery to an approved mailbox. Scheduled emails contain aggregate exposure counts
                and public feed statistics. Supplier names stay out of email.</p>
        </details>
    </section>
}

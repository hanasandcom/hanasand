'use client'

import FirstRefund from './firstRefund'
import Link from 'next/link'
import { useState } from 'react'
import { submitContactRequest } from '@/utils/contact/submitContactRequest'

export default function Refund({ plan }: { plan: string }) {
    const [busy, setBusy] = useState(false)
    const [ticket, setTicket] = useState('')
    const [error, setError] = useState('')
    const field = 'rounded-lg border border-ui-border bg-ui-panel p-3'
    return <details className='w-full text-sm'>
        <summary className='cursor-pointer text-ui-muted hover:text-ui-text'>Request a refund</summary>
        <FirstRefund/>
        {ticket ? <p role='status' className='py-4'>Request received · {ticket}. We’ll reply by email.</p> :
            <form className='mt-4 grid gap-3' onSubmit={async event => {
                event.preventDefault()
                if (busy) return
                const fields = new FormData(event.currentTarget)
                setBusy(true)
                setError('')
                try {
                    const result = await submitContactRequest({
                        name: String(fields.get('name')), email: String(fields.get('email')),
                        subject: 'Refund request · ' + plan,
                        message: 'Please review my subscription payment for a refund. ' + fields.get('reason'),
                        source: '/subscription', website: '',
                    })
                    setTicket(result.ticketId || 'Sent for review')
                } catch { setError('Could not send your request. Contact contact@hanasand.com for help.') }
                finally { setBusy(false) }
            }}>
                <p className='text-ui-muted'>
                    We review refunds under our <Link href='/terms' className='underline'>terms</Link>.
                    A manual review request leaves renewal unchanged.</p>
                <input className={field} name='name' autoComplete='name' required placeholder='Full name' aria-label='Full name'/>
                <input className={field} name='email' autoComplete='email'
                    required type='email' placeholder='Account email' aria-label='Account email'/>
                <textarea className={field} name='reason' required maxLength={2000}
                    placeholder='Which payment and what happened? Leave out card details.' aria-label='Payment and reason'/>
                <button className='justify-self-start rounded-lg bg-ui-text px-4 py-2 text-ui-canvas'
                    disabled={busy}>{busy ? 'Sending…' : 'Send for review'}</button>
                {error && <p role='alert'>{error}</p>}
            </form>}
    </details>
}

'use client'

import { useState } from 'react'
import { CalendarPlus, ReceiptText } from 'lucide-react'

type Receipt = { number: string | null, amount: number, paidAt: string, url: string | null }

export function reminder(renewal: string, now = Date.now()) {
    const stamp = (time: number) => new Date(time).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
    const date = Date.parse(renewal)
    if (!Number.isFinite(date) || date <= now) return null
    const when = stamp(date)
    return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Hanasand//Billing//EN','BEGIN:VEVENT',
        'UID:renewal-'+when+'@hanasand.com','DTSTAMP:'+stamp(now),'DTSTART:'+when,'SUMMARY:Hanasand subscription renewal',
        'URL:https://hanasand.com/subscription','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Review your Hanasand renewal',
        'TRIGGER:-P3D','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}

export default function Receipts({ renewal }: { renewal?: string | null }) {
    const [rows, setRows] = useState<Receipt[]>()
    const [error, setError] = useState(false)
    const event = renewal && reminder(renewal)
    return <details className='w-full text-sm' onToggle={async e => {
        if (!e.currentTarget.open || rows) return
        setError(false)
        try {
            const response = await fetch('/api/billing/receipts', { cache: 'no-store' })
            const data = await response.json()
            if (!response.ok || !Array.isArray(data)) throw new Error()
            setRows(data)
        } catch { setError(true) }
    }}>
        <summary className='cursor-pointer text-ui-muted hover:text-ui-text'>Receipts &amp; reminders</summary>
        {event && <a download='hanasand-renewal.ics' href={'data:text/calendar;charset=utf-8,'+encodeURIComponent(event)}
            className='mt-3 inline-flex items-center gap-2'><CalendarPlus size={15}/>Add next renewal to calendar</a>}
        <div className='mt-3 divide-y divide-ui-border'>
            {error ? <p>Open Stripe for payment history.</p> : !rows ? <p>Loading receipts…</p> :
                !rows.length ? <p>No recent receipts. Check Stripe for older invoices.</p> :
                    rows.map(row => <div key={row.number || row.paidAt} className='flex flex-wrap items-center gap-3 py-3'>
                        <ReceiptText size={16}/>
                        <span>Hanasand · {new Date(row.paidAt).toLocaleDateString()}</span>
                        <span className='ml-auto tabular-nums'>{(row.amount/100).toFixed(2)} kr</span>
                        {row.url && <a href={row.url} target='_blank' rel='noopener noreferrer' className='underline'>
                            {row.number || 'Invoice'} ↗</a>}
                    </div>)}
        </div>
    </details>
}

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Users, Wallet } from 'lucide-react'
import { limitPreview } from './spending'
import type { UsageData } from './usage'

export function BillingControls({ data, refresh }: { data: UsageData, refresh: () => void }) {
    const [saving,setSaving] = useState(false)
    const [note,setNote] = useState('')
    const [draft, setDraft] = useState('')
    useEffect(() => {
        function showLimit() {
            if (window.location.hash !== '#spending-limit') return
            const panel = document.getElementById('spending-limit')
            if (panel instanceof HTMLDetailsElement) {
                panel.open = true
                panel.scrollIntoView()
            }
        }
        showLimit()
        window.addEventListener('hashchange', showLimit)
        return () => window.removeEventListener('hashchange', showLimit)
    }, [])
    async function save(limit: number | null) {
        setSaving(true)
        setNote('')
        try {
            const response = await fetch('/api/billing/status?limit=1', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({limit}),
            })
            if (!response.ok) throw new Error()
            setDraft('')
            setNote(limit === null?'Limit removed.':'Limit saved.')
            refresh()
        } catch { setNote('Could not save your limit. Try again.') }
        finally { setSaving(false) }
    }
    return <div className='divide-y divide-ui-border border-t border-ui-border text-sm'>
        <details id='team'>
            <summary className='flex cursor-pointer items-center gap-2 py-4'><Users size={16}/> Team activity
                <span className='ml-auto text-xs text-ui-muted'>30 days ＋</span></summary>
            <p className='text-xs text-ui-muted'>AI runs on resources you own</p>
            <table className='my-3 w-full text-right tabular-nums'>
                <thead className='text-xs text-ui-muted'><tr><th className='text-left'>Member</th><th>Runs</th><th>Tokens</th></tr></thead>
                <tbody>{data.memberUsage?.map(row=><tr key={row.name}>
                    <td className='max-w-32 truncate py-2 text-left'>{row.name}</td><td>{row.runs}</td>
                    <td>{row.tokens.toLocaleString()}</td>
                </tr>)}</tbody>
            </table>
            {!data.memberUsage?.length && <p className='mb-3 text-ui-muted'>No runs recorded.</p>}
            <div className='mb-4 flex flex-wrap gap-5'><Link href='/organizations/team'>Invites & roles ↗</Link>
                <Link href='/organizations/watchlists'>Shared watchlists ↗</Link></div>
        </details>
        <details id='spending-limit' className='scroll-mt-20'>
            <summary className='flex cursor-pointer items-center gap-2 py-4'><Wallet size={16}/> Monthly spending limit
                <span className='ml-auto text-xs text-ui-muted'>
                    {data.checkoutLimit == null?'Off':data.checkoutLimit+' kr'} ＋</span></summary>
            <p className='text-xs text-ui-muted'>New purchases count toward your total monthly price, including pending checkouts.
                Lowering the limit won’t cancel renewals or payment links already issued.</p>
            {data.spend && <div className='mt-3 grid gap-1 text-xs'>
                <p>Subscriptions · {data.spend.unknown?'Some prices unavailable':data.spend.recurring+' kr/month'}</p>
                <p>Pending · {data.spend.pending} kr/month</p>
                {data.checkoutLimit != null && !data.spend.unknown &&
                    <p>Available · {Math.max(0,data.checkoutLimit-data.spend.recurring-data.spend.pending)} kr/month</p>}
                {data.spend.unknown && data.checkoutLimit != null && <p>New checkouts are blocked while a price is unavailable.</p>}
            </div>}
            <p className='mt-2 text-xs text-ui-muted'>Unused reservations clear automatically. Set 0 to block new purchases.</p>
            <form className='flex flex-wrap items-center gap-3 py-3' onSubmit={event=>{
                event.preventDefault()
                void save(Number(new FormData(event.currentTarget).get('amount')))
            }}>
                <input key={data.checkoutLimit} aria-label='Monthly spending limit in kroner'
                    disabled={saving} onChange={event => { setDraft(event.target.value); setNote('') }}
                    aria-describedby='limit-preview' name='amount' type='number' min={0} max={999999}
                    defaultValue={data.checkoutLimit ?? ''} required className='w-28 rounded-lg bg-ui-panel p-2'/> kr
                <button disabled={saving} className='rounded-lg bg-ui-raised px-3 py-2'>Save</button>
                {data.checkoutLimit != null && <button type='button' disabled={saving} onClick={()=>save(null)}>Remove</button>}
            </form>
            <p id='limit-preview' className='text-xs text-ui-muted' aria-live='polite'>{limitPreview(draft, data.spend)}</p>
            <p role='status'>{note}</p>
        </details>
    </div>
}

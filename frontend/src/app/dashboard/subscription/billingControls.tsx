import { useState } from 'react'
import Link from 'next/link'
import { Users, Wallet } from 'lucide-react'
import type { UsageData } from './usage'

export function BillingControls({ data, refresh }: { data: UsageData, refresh: () => void }) {
    const [saving,setSaving] = useState(false)
    const [note,setNote] = useState('')
    async function save(limit: number | null) {
        setSaving(true)
        setNote('')
        try {
            const response = await fetch('/api/billing/status?limit=1', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({limit}),
            })
            if (!response.ok) throw new Error()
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
        <details>
            <summary className='flex cursor-pointer items-center gap-2 py-4'><Wallet size={16}/> Checkout limit
                <span className='ml-auto text-xs text-ui-muted'>
                    {data.checkoutLimit == null?'Off':data.checkoutLimit+' kr'} ＋</span></summary>
            <p className='text-xs text-ui-muted'>Maximum monthly price per new checkout. Set 0 to block new checkouts.
                Existing sessions and renewals are unaffected.</p>
            <form className='flex flex-wrap items-center gap-3 py-3' onSubmit={event=>{
                event.preventDefault()
                void save(Number(new FormData(event.currentTarget).get('amount')))
            }}>
                <input key={data.checkoutLimit} aria-label='Checkout limit in kroner' name='amount' type='number' min={0} max={999999}
                    defaultValue={data.checkoutLimit ?? ''} required className='w-28 rounded-lg bg-ui-panel p-2'/> kr
                <button disabled={saving} className='rounded-lg bg-ui-raised px-3 py-2'>Save</button>
                {data.checkoutLimit != null && <button type='button' disabled={saving} onClick={()=>save(null)}>Remove</button>}
            </form>
            <p role='status'>{note}</p>
        </details>
    </div>
}

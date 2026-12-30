import { useState } from 'react'
import { Bell, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { openHomeChat } from '@/components/header/homeChat'
import { bundles, packageId } from '../../pricing/estimate'
import { comparePackage, splitUsage, warnings } from './forecast'
import type { Run, UsageData } from './usage'

const thresholds = [0,50,75,80,90,95,100]
const money = (n: number)=>n.toLocaleString('en-US',{maximumFractionDigits:2})+' kr'

export function Insights({data,labels,refresh}: {data: UsageData,labels: Record<string,string>,refresh: () => void}) {
    const [saving,setSaving] = useState(false)
    const [note,setNote] = useState('')
    const threshold = data.alertThreshold ?? 80
    async function save(value: number) {
        setSaving(true)
        setNote('')
        try {
            const response = await fetch('/api/billing/status?limit=1',{
                method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({alertThreshold:value}),
            })
            if (!response.ok || (await response.json()).alertThreshold!==value) throw Error()
            setNote(value?'Saved for your account.':'New alerts turned off.')
            refresh()
        } catch { setNote('Could not save your alert setting. Try again.') }
        finally { setSaving(false) }
    }
    const meters = data.quotas.filter(m=>m.resetsAt)
    if (data.spend && !data.spend.unknown && data.checkoutLimit!=null) {
        meters.push({key:'monthlyNok',used:data.spend.recurring+data.spend.pending,limit:data.checkoutLimit,remaining:null})
    }
    const alerts = warnings(meters,threshold)
    const pkg = data.packageSubscription
    const limits = data.entitlements?.find(e=>e.planId===packageId)?.quotas
    const recommendation = pkg?.active && limits ? comparePackage(limits,pkg.monthlyNok,data.quotas) : null
    function preview() {
        if (!recommendation) return
        try {
            const index = bundles.findIndex(([name])=>name===recommendation.name)
            sessionStorage.setItem('package-v4',JSON.stringify({index,limits:recommendation.limits}))
        } catch { /* The pricing builder also works without storage. */ }
    }
    return <section className='grid gap-3 border-b border-ui-border py-4 text-sm' aria-label='Monthly forecast'>
        {data.spend && <div className='flex flex-wrap items-baseline justify-between gap-2'>
            <span>Monthly cost at current rates</span>
            <strong className='tabular-nums'>{data.spend.unknown?'Unavailable':money(data.spend.recurring)}</strong>
        </div>}
        {!!data.spend?.pending && <p className='text-xs text-ui-muted'>Pending checkouts could add {money(data.spend.pending)} per month.</p>}
        <label className='flex flex-wrap items-center gap-2 text-xs text-ui-muted'>
            <Bell size={14}/>Notify me at
            <select value={threshold} className='rounded-lg bg-ui-panel px-2 py-1.5 text-ui-text'
                disabled={saving || data.alertThreshold==null} onChange={e=>void save(Number(e.target.value))}>
                {thresholds.map(n=><option key={n} value={n}>{n?n+'%':'Off'}</option>)}
            </select>
        </label>
        <p className='text-xs text-ui-muted'>Applies to daily and monthly quotas and your spending limit, including pending checkouts.{' '}
            <Link href='/notifications' className='underline'>View notifications</Link></p>
        <div role='status' className='empty:hidden'>
            {note && <p className='text-xs'>{note}</p>}
            {!!alerts.length && <p className='text-ui-danger'>{alerts.map(m=>labels[m.key]||m.key).join(', ')} · {threshold}% or more used</p>}
        </div>
        {recommendation && <details>
            <summary className='cursor-pointer'>Save an estimated {money(recommendation.saving)} per month</summary>
            <div className='mt-3 grid gap-2 text-xs text-ui-muted'>
                <p>{recommendation.name} with custom limits · {money(recommendation.total)}/month</p>
                <p>Based on your usage so far, projected through reset with 20% extra capacity.</p>
                <p>{recommendation.changes.join(' · ')}</p>
                <div className='flex flex-wrap gap-5 py-1 text-ui-text'>
                    <Link href='/pricing?resume=1' onClick={preview}>Compare package ↗</Link>
                    <button className='flex items-center gap-1' onClick={()=>openHomeChat([
                        'Explain the tradeoffs of switching my package and recommend whether to keep my current capacity.',
                        'Do not make changes. Monthly price in NOK '+pkg?.monthlyNok+' → '+recommendation.total+'.',
                        'Suggested limits based on projected use plus 20% headroom. AI in millions of tokens, logs in GB. '+recommendation.changes.join(', '),
                    ].join(' '))}><Sparkles size={13}/>Review with AI</button>
                </div>
            </div>
        </details>}
    </section>
}

export function Attribution({runs}: {runs: Run[]}) {
    const [key,setKey] = useState<'member'|'project'>('project')
    if (!runs.length) return null
    const rows = splitUsage(runs,key)
    return <section className='border-t border-ui-border py-5 text-sm'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
            <h2 className='font-semibold'>AI cost estimates</h2>
            <div className='rounded-xl bg-ui-panel p-1'>
                {(['project','member'] as const).map(k=><button key={k} aria-pressed={key===k}
                    onClick={()=>setKey(k)} className='rounded-lg px-3 py-2 text-xs text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text'>
                    {k==='member'?'By member':'By project'}
                </button>)}
            </div>
        </div>
        <table className='my-3 w-full table-fixed text-right text-xs tabular-nums'>
            <thead className='text-ui-muted'><tr><th className='w-2/5 text-left'>{key==='member'?'Member':'Project'}</th>
                <th className='w-1/6'>Runs</th><th>Tokens</th><th>Est. NOK</th></tr></thead>
            <tbody>{rows.map(row=><tr key={row.name} className='wrap-anywhere'>
                <td className='py-2 text-left'>{row.name}</td><td>{row.runs}</td>
                <td>{row.tokens.toLocaleString()}</td>
                <td>{row.cost==null?'—':row.cost>0 && row.cost<0.01?'<0.01':row.cost.toFixed(2)}</td>
            </tr>)}</tbody>
        </table>
        <p className='text-xs text-ui-muted'>Estimated processing costs for completed runs. These don’t add to your subscription bill.</p>
    </section>
}

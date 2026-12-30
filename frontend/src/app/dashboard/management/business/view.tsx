'use client'

import { Receipts, Retention, type Lifecycle } from './lifecycle'
import { useState } from 'react'
import { CartesianGrid, ComposedChart, Line, Bar, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

type Row = {
    name: string
    plan: string
    revenue: number
    profit: number | null
    ai: number
    infrastructure: number
    fees: number
    overhead: number
    missing: number
    cost: number
}
type Month = { month: string, signups: number, converted: number, starts: number, churn: number }
type Report = {
    lifecycle: Lifecycle
    products: Row[]
    accounts: Row[]
    plans: Row[]
    growth: Month[]
    total: Row & { customers: number }
    test: boolean
    rates: { instance: number, millionTokens: number, payment: number, fixed: number, overhead: number }
}

const nok = (n: number | null) => n === null ? '—' : n.toLocaleString('en-GB', { maximumFractionDigits: 2 })
const blue = '#80b9f4'
const red = '#ee777f'

function Trend({ growth, signup }: { growth: Month[], signup?: boolean }) {
    return <section className='min-w-0'>
        <h2 className='font-semibold'>{signup ? 'Signup conversion' : 'Subscription growth'}</h2>
        <div className='my-3 flex gap-4 text-xs'>
            <span style={{ color: blue }}>{signup ? 'Signups' : 'Starts'}</span>
            <span style={{ color: red }}>{signup ? 'Currently subscribed' : 'Cancellations'}</span>
        </div>
        <div className='h-48 text-xs text-ui-muted'>
            <ResponsiveContainer>
                <ComposedChart data={growth}>
                    <CartesianGrid vertical={false} stroke='currentColor' opacity={0.15} />
                    <XAxis dataKey='month' tickFormatter={v => String(v).slice(2)} tickLine={false} stroke='currentColor' />
                    <YAxis allowDecimals={false} width={36} tickLine={false} axisLine={false} stroke='currentColor' />
                    <Tooltip cursor={{ opacity: 0.12 }} contentStyle={{ background: 'var(--ui-panel)', borderRadius: 10 }} />
                    <Bar dataKey={signup ? 'signups' : 'starts'} fill={blue} maxBarSize={18}
                        name={signup ? 'Signups' : 'Starts'} radius={[4, 4, 0, 0]} />
                    <Line dataKey={signup ? 'converted' : 'churn'} stroke={red} strokeWidth={2}
                        name={signup ? 'Currently subscribed' : 'Cancellations'} type='monotone' dot={{ r: 2 }} />
                </ComposedChart>
            </ResponsiveContainer>
        </div>
    </section>
}

function Breakdown({ report }: { report: Report }) {
    const [mode, setMode] = useState('Product')
    const customers = mode === 'Customer'
    const [query, setQuery] = useState('')
    const [limit, setLimit] = useState(20)
    const rows = customers ? report.accounts.filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase()))
        : mode === 'Product' ? report.products : report.plans
    const peak = Math.max(1, ...rows.map(row => row.revenue))
    return <section>
        <div className='flex flex-wrap items-center justify-between gap-3'>
            <h2 className='font-semibold'>Estimated monthly profit · NOK</h2>
            <div className='rounded-xl bg-ui-panel p-1'>
                {['Product', 'Plan mix', 'Customer'].map(name => <button key={name} aria-pressed={mode === name}
                    className='rounded-lg px-3 py-2 text-sm aria-pressed:bg-white/10' onClick={() => setMode(name)}>
                    {name}
                </button>)}
            </div>
        </div>
        {customers && <input type='search' placeholder='Find a customer' aria-label='Find a customer' value={query}
            className='mt-4 w-full rounded-xl border border-ui-border bg-ui-panel p-3' onChange={e => setQuery(e.target.value)} />}
        <div className='overflow-x-auto'>
            <table className='mt-4 w-full whitespace-nowrap text-right text-sm tabular-nums'>
                <thead className='text-ui-muted'><tr>
                    <th className='py-3 text-left'>{mode}</th>
                    {['Revenue', 'Compute', 'AI', 'Fees', 'Overhead', 'Profit'].map(key => <th key={key} className='pl-5'>{key}</th>)}
                </tr></thead>
                <tbody>{rows.slice(0, limit).map(row => <tr key={row.name} className='border-t border-ui-border'>
                    <th className='py-3 text-left font-medium'>{row.name}
                        {customers ? <div className='text-xs text-ui-muted'>{row.plan}</div>
                            : <div className='mt-1 h-1 rounded-full' style={{ width: 100 * row.revenue / peak + '%', background: blue }} />}
                    </th>
                    <td className='pl-5'>{row.missing ? '—' : nok(row.revenue)}</td>
                    <td className='pl-5'>{nok(row.infrastructure)}</td>
                    <td className='pl-5'>{nok(row.ai)}</td>
                    <td className='pl-5'>{row.missing ? '—' : nok(row.fees)}</td>
                    <td className='pl-5'>{nok(row.overhead)}</td>
                    <td className='pl-5 font-semibold' style={{ color: (row.profit ?? 0) < 0 ? red : undefined }}>{nok(row.profit)}</td>
                </tr>)}</tbody>
            </table>
        </div>
        {!rows.length && <p className='py-4 text-ui-muted'>No matching activity.</p>}
        {rows.length > limit && <button className='py-3' onClick={() => setLimit(limit + 20)}>Show more</button>}
    </section>
}

export default function BusinessView({ report }: { report: Report }) {
    const { total, growth, rates } = report
    const signups = growth.reduce((sum, m) => sum + m.signups, 0)
    const converted = growth.reduce((sum, m) => sum + m.converted, 0)
    const metrics = [
        ['Monthly revenue', total.missing ? '—' : nok(total.revenue)],
        ['Estimated cost', total.missing ? '—' : nok(total.cost)],
        ['Estimated profit', nok(total.profit)],
        ['Subscribed now', signups ? (100 * converted / signups).toFixed(1) + '%' : '—'],
    ]
    return <main className='mx-auto w-full max-w-5xl space-y-8 py-8'>
        <header>
            <h1 className='text-3xl font-bold tracking-tight'>Business</h1>
            <p className='mt-2 text-sm text-ui-muted'>
                {report.test ? 'Stripe test mode · Simulated revenue' : 'Recurring prices · Before tax adjustments and refunds'}
                {' · '}{total.customers} subscribers · NOK
            </p>
        </header>
        {total.missing > 0 && <p>Missing rates for {total.missing} subscriptions. Affected totals are unavailable.</p>}
        <dl className='grid grid-cols-2 gap-6 border-y border-ui-border py-6 sm:grid-cols-4'>
            {metrics.map(([name, value]) => <div key={name}>
                <dt className='text-sm text-ui-muted'>{name}</dt>
                <dd className='mt-2 text-2xl font-semibold tabular-nums'>{value}</dd>
            </div>)}
        </dl>
        <Receipts daily={report.lifecycle.daily} />
        <div className='grid gap-8 lg:grid-cols-2'>
            <Trend growth={growth} />
            <Trend growth={growth} signup />
        </div>
        <p className='text-xs text-ui-muted'>
            {converted} of {signups} active accounts created in the last 12 calendar months subscribe now.
            Cancellation dates use the last subscription update. Current month is partial.
        </p>
        <Retention {...report.lifecycle} />
        <Breakdown report={report} />
        <details className='border-t border-ui-border pt-4 text-sm text-ui-muted'>
            <summary className='cursor-pointer'>How estimates work</summary>
            <p className='mt-3 leading-6'>
                Active subscriptions at current rates, including failover. Each account appears once under its combination of plans.
                Shared costs are allocated by product share of revenue. No infrastructure invoices are linked.
                Costs assume {rates.instance} kr per current instance, {rates.millionTokens} kr per million recorded AI tokens
                over the past 30 days, {(100 * rates.payment).toFixed(1)}% plus {rates.fixed} kr per subscription for payments and Climate,
                and {rates.overhead} kr per subscriber. Unsubscribed accounts include compute and AI costs only.
            </p>
        </details>
    </main>
}

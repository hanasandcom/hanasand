'use client'

import { CartesianGrid, ComposedChart, Line, Bar, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export type Lifecycle = {
    daily: { day: string, gross: number, renewal: number }[]
    reasons: { reason: string, count: number }[] | null
    cohorts: { month: string, registered: number, paid: number, retained: number }[] | null
}

const money = (value: number) => value.toLocaleString('en-GB', { maximumFractionDigits: 2 }) + ' kr'
const share = (value: number, total: number) => total ? (100 * value / total).toFixed(1) + '%' : '—'

export function Receipts({ daily }: Pick<Lifecycle, 'daily'>) {
    const gross = daily.reduce((sum, row) => sum + row.gross, 0)
    const recurring = daily.reduce((sum, row) => sum + row.renewal, 0)
    return <section>
        <h2 className='font-semibold'>Daily revenue · 30 days</h2>
        {gross ? <>
            <div className='my-4 flex flex-wrap gap-4 text-sm'>
                <span style={{ color: '#80b9f4' }}>Paid invoices · {money(gross)}</span>
                <span style={{ color: '#ee777f' }}>Recurring renewals · {money(recurring)}</span>
            </div>
            <div className='h-56 text-xs text-ui-muted'>
                <ResponsiveContainer>
                    <ComposedChart data={daily}>
                        <CartesianGrid vertical={false} stroke='currentColor' opacity={0.15} />
                        <XAxis dataKey='day' tickFormatter={v => String(v).slice(5)} minTickGap={24} stroke='currentColor' />
                        <YAxis width={64} tickLine={false} axisLine={false} stroke='currentColor' />
                        <Tooltip formatter={v => money(Number(v))} contentStyle={{ background: 'var(--ui-panel)', borderRadius: 10 }} />
                        <Bar dataKey='gross' fill='#80b9f4' maxBarSize={22} name='Paid invoices' radius={[4, 4, 0, 0]} />
                        <Line dataKey='renewal' stroke='#ee777f' name='Recurring renewals' strokeWidth={2} dot={{ r: 2 }} />
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
        </> : <p className='py-3 text-sm text-ui-muted'>No paid NOK invoices recorded in this period.</p>}
        <p className='text-xs text-ui-muted'>Recorded subscription invoices only · UTC · Includes tax, before refunds</p>
    </section>
}

export function Retention({ cohorts, reasons }: Lifecycle) {
    const rows = cohorts ?? []
    const sum = (key: 'registered' | 'paid' | 'retained') => rows.reduce((total, row) => total + row[key], 0)
    const registered = sum('registered')
    const paid = sum('paid')
    const retained = sum('retained')
    return <section className='grid gap-8 border-t border-ui-border pt-6 md:grid-cols-2'>
        <div>
            <h2 className='font-semibold'>Free to paid · 12 signup cohorts</h2>
            {['Signed up', 'Paid an invoice', 'Still subscribed'].map((label, index) => {
                const value = [registered, paid, retained][index]
                return <div key={label} className='mt-4 text-sm tabular-nums'>
                    <div className='flex justify-between'><span>{label}</span><span>{value}</span></div>
                    <div className='mt-2 h-1.5 rounded-full bg-ui-panel'>
                        <div className='h-full rounded-full bg-[#80b9f4]' style={{ width: share(value, registered) === '—'
                            ? 0 : share(value, registered) }} />
                    </div>
                </div>
            })}
            <details className='mt-4 text-sm'>
                <summary className='cursor-pointer'>Paid conversion {share(paid, registered)} · Retention {share(retained, paid)}</summary>
                <table className='mt-3 w-full text-right text-xs tabular-nums'>
                    <thead><tr><th className='text-left'>Signup</th><th>Accounts</th><th>Paid</th><th>Retention</th></tr></thead>
                    <tbody>{rows.map(row => <tr key={row.month}>
                        <td className='py-1 text-left'>{row.month}</td><td>{row.registered}</td>
                        <td>{row.paid}</td><td>{share(row.retained, row.paid)}</td>
                    </tr>)}</tbody>
                </table>
            </details>
        </div>
        <div>
            <h2 className='font-semibold'>Cancellation reasons · 12 months</h2>
            {reasons?.length ? reasons.map(row => <div key={row.reason} className='flex justify-between border-b border-ui-border py-3'>
                <span className='capitalize'>{row.reason.replaceAll('_', ' ')}</span><span>{row.count}</span>
            </div>) : <p className='mt-3 text-sm text-ui-muted'>No Stripe cancellation events recorded.</p>}
        </div>
        <p className='text-xs text-ui-muted md:col-span-2'>
            Retention counts accounts with a recorded payment and an active subscription today. Missing Stripe events can lower counts.
        </p>
    </section>
}

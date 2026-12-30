import { useState } from 'react'
import { reviewCalendar } from './schedule'

export default function ReviewSchedule({ days, end }: { days: number, end: number }) {
    const [date, setDate] = useState(new Date(end + 86400000).toISOString().slice(0, 10))
    const [time, setTime] = useState('09:00')
    const [weekly, setWeekly] = useState(days === 7)
    const start = Date.parse(date + 'T' + time + ':00Z')
    const calendar = reviewCalendar(days, start, weekly ? 'weekly' : 'monthly', end)
    const field = 'mt-1 block rounded-md border border-ui-border bg-ui-panel px-3 py-2'
    return (
        <details className='rounded-lg border border-ui-border p-4 text-sm print:hidden'>
            <summary className='cursor-pointer font-semibold'>Schedule a recurring review</summary>
            <p className='my-3 text-ui-muted'>
                Import this reminder into your calendar. Its link opens a fresh {days}-day report for the active workspace after sign-in.
                No findings are included or emailed.
            </p>
            <div className='mb-4 flex flex-wrap gap-4'>
                <label>First review<input type='date' className={field} value={date} onChange={e => setDate(e.target.value)} /></label>
                <label>Time (UTC)<input type='time' className={field} value={time} onChange={e => setTime(e.target.value)} /></label>
                <label>Repeat<select className={field} value={weekly ? 'weekly' : 'monthly'}
                    onChange={e => setWeekly(e.target.value === 'weekly')}>
                    <option value='weekly'>Weekly</option>
                    <option value='monthly'>Monthly</option>
                </select></label>
            </div>
            {!weekly && new Date(start).getUTCDate() > 28 && <p className='mb-3'>Shorter months use the last day of the month.</p>}
            {calendar ? <a className='font-semibold underline' href={'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendar)}
                download='hanasand-review.ics'>
                Download calendar reminder
            </a> : <p role='status'>Choose a future date and time.</p>}
        </details>
    )
}

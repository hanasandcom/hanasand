import Link from 'next/link'
import CopyCodeButton from './copyCodeButton'
import { eventExample } from './eventExample'

export default function MonitoringGuide() {
    return (
        <section id='security-monitoring' aria-labelledby='intake-title' className='scroll-mt-24 border-b border-ui-border'>
            <div className='mx-auto grid max-w-7xl items-start gap-6 px-4 py-8 md:px-8 lg:grid-cols-2'>
                <div className='grid gap-3 text-sm leading-6 text-ui-muted'>
                    <h2 id='intake-title' className='text-2xl font-semibold text-ui-text'>Send a security event</h2>
                    <p>Use an <Link className='underline' href='#api-access'>organization key</Link> with <code>POST /mill</code> access. Set <code>HANASAND_API_KEY</code> in your terminal. Running this example records a sample login, so choose a test organization.</p>
                    <p>Send one JSON object or an <code>events</code> array of up to 5,000 objects. Include a timestamp on each event. For HTTP 400 check the fields, for 401 check the key and scope, and for 413 split the batch.</p>
                    <p>HTTP 202 confirms receipt. Save <code>ingestion_id</code> and compare <code>stored_events</code> with <code>dropped_events</code>. Retention rules can drop events. A single successful login may produce no finding.</p>
                    <div className='flex flex-wrap gap-4 font-medium text-ui-text'>
                        <Link className='underline' href='/solutions/security-monitoring'>Detection rules</Link>
                        <Link className='underline' href='/cases'>Review cases</Link>
                    </div>
                </div>
                <div className='min-w-0 rounded-lg border border-ui-border bg-ui-panel'>
                    <div className='flex items-center justify-between gap-2 border-b border-ui-border px-4 py-3 text-sm font-semibold'>
                        <code>POST /mill</code><CopyCodeButton value={eventExample} />
                    </div>
                    <pre className='overflow-x-auto whitespace-pre-wrap break-all p-4 text-sm leading-6 text-ui-muted'>{eventExample}</pre>
                </div>
            </div>
        </section>
    )
}

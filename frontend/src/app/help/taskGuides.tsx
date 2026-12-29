import Link from 'next/link'
import { ArrowUpRight, ChevronDown } from 'lucide-react'

const guides = [
    {
        area: 'Build',
        title: 'Verify a code change',
        steps: [
            ['Plan with AI', '/ai', 'Describe the current behavior and the change you want. Ask for one test that fails before the fix.'],
            ['Open a workspace', '/s', 'Reproduce the problem, make the smallest change and rerun the same test.'],
            ['Review the repository', '/repositories', 'Check the diff for unintended changes before sharing it. Sign in to see your repositories.'],
        ],
    },
    {
        area: 'Run',
        title: 'Investigate a slow service',
        steps: [
            ['Check response time', '/test', 'Check an endpoint you control. Note its response time, status code and the time of the check.'],
            ['Compare logs', '/logs/search', 'With system access, filter by service and time. Compare slow requests with a healthy period.'],
            ['Inspect containers', '/system/containers', 'If you have access, check for restarts around the same time. Repeat the original check after a fix.'],
        ],
    },
    {
        area: 'Secure',
        title: 'Review a company exposure',
        steps: [
            ['Search intelligence', '/ti', 'Start with a company name or domain. Compare the source, publication date and domain before treating a claim as confirmed.'],
            ['Review alerts', '/findings', 'In your organization, compare the matched term with the evidence and rule out similarly named companies.'],
            ['Track a case', '/cases', 'Record the evidence, what remains uncertain and who will follow up.'],
        ],
    },
]

export default function TaskGuides({ dashboard = false, hasOrganization = false }) {
    return (
        <section aria-label='Task guides' className='rounded-xl border border-ui-border bg-ui-panel px-5 py-4 text-ui-text'>
            {dashboard && <div className='mb-2 flex flex-wrap items-center justify-between gap-2'>
                <h2 className='text-base font-semibold'>Start a task</h2>
                <Link className='text-sm font-medium text-ui-primary hover:underline' href='/help'>Help center</Link>
            </div>}
            <div className='divide-y divide-ui-border'>
                {guides.map(({ area, title, steps }) => (
                    <details key={area} open={!dashboard} className='group'>
                        <summary className='flex min-h-12 cursor-pointer items-center gap-3 py-2 text-sm font-semibold'>
                            <span className='w-14 shrink-0 text-ui-muted'>{area}</span>
                            {title}
                            <ChevronDown aria-hidden size={16} className='ml-auto shrink-0 group-open:rotate-180' />
                        </summary>
                        <ol className='grid list-decimal gap-4 pb-5 pl-5 text-sm marker:text-ui-muted'>
                            {area === 'Secure' && !hasOrganization && <li>
                                <Link className='font-semibold text-ui-primary hover:underline' href='/organizations'>Choose an organization</Link>
                                <p className='mt-1 text-ui-muted'>Search is public. Sign in and select or create an organization for shared alerts and cases.</p>
                            </li>}
                            {steps.map(([label, href, detail]) => (
                                <li key={href}>
                                    <Link className='inline-flex items-center gap-1 font-semibold text-ui-primary hover:underline' href={href} prefetch={false}>
                                        {label}<ArrowUpRight aria-hidden size={14} />
                                    </Link>
                                    <p className='mt-1 max-w-2xl leading-6 text-ui-muted'>{detail}</p>
                                </li>
                            ))}
                        </ol>
                    </details>
                ))}
            </div>
        </section>
    )
}

import { Boxes, Crosshair, Workflow } from 'lucide-react'
import ReportRow from './report-row'
import type { actorBrief } from '@/utils/ti/actorBrief'

export default function CatalogFacts({ brief }: { brief: NonNullable<ReturnType<typeof actorBrief>> }) {
    const rows = [
        { icon: Crosshair, title: 'Campaigns', path: 'campaigns', items: brief.campaigns },
        { icon: Boxes, title: 'Software', path: 'software', items: brief.software },
        { icon: Workflow, title: 'Techniques', path: 'techniques', items: brief.techniques },
    ].filter(row => row.items.length)
    if (!brief.referenceId || !rows.length) return null
    return <section aria-label={'MITRE ATT&CK ' + brief.version}>
        {rows.map(row => <ReportRow key={row.path} icon={row.icon} title={row.title} count={row.items.length}>
            <div className='mt-2 grid max-h-72 gap-1 overflow-auto text-sm sm:grid-cols-2'>
                {row.items.map(item => <a key={item.id} className='rounded-md px-2 py-1 hover:bg-ui-raised'
                    href={'https://attack.mitre.org/' + row.path + '/' + item.id.replace('.', '/') + '/'}>
                    <span className='mr-2 font-mono text-xs text-ui-muted'>{item.id}</span>{item.name}
                    {item.start && <span className='ml-2 text-xs text-ui-muted'>{item.start.slice(0, 10)}</span>}
                </a>)}
            </div>
        </ReportRow>)}
    </section>
}

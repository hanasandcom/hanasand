import Link from 'next/link'
import { Download, Globe2, Search } from 'lucide-react'
import { investigationDomain } from '@/components/ti/investigation'
import { evidenceRows } from './sandboxEvidence'

export function SandboxCaseEvidence({ notes, sources=[] }: {notes: (string | undefined)[], sources?: (string | undefined)[]}) {
    const rows = evidenceRows(notes)
    if (!rows.length) return null
    const report = ['# Investigation', '', ...rows.map(row => '- ' + row)]
    const hashes = [...new Set(sources.filter(hash => hash && /^[a-f0-9]{64}$/i.test(hash)))]
    if (hashes.length) report.push('', '## Case evidence (SHA-256)', ...hashes.map(hash => '- ' + hash))
    return <section className='grid gap-2 px-4 py-3 text-xs text-ui-muted'>
        <div className='flex items-center gap-2'><Globe2 size={15}/>Sandbox
            <a title='Export evidence' aria-label='Export evidence' download='investigation.md' className='ml-auto rounded p-2 hover:bg-ui-raised' href={'data:text/markdown;charset=utf-8,'+encodeURIComponent(report.join('\n'))}><Download size={15}/></a>
        </div>
        {rows.map(row => {
            const [,subject,...counts] = row.split(' · ')
            const term = encodeURIComponent(subject!)
            return <div key={row} className='flex flex-wrap items-center gap-2'>
                <Link className='min-w-0 break-all font-medium text-ui-text hover:underline' href={investigationDomain(subject)?'/sandbox?domain='+term:'/ti/'+term} prefetch={false}>{subject}</Link>
                {counts.join(' · ')}
                <Link aria-label={'Related findings for '+subject} title='Related findings' href={'/findings?q='+term} prefetch={false} className='rounded p-2 hover:bg-ui-raised'><Search size={14}/></Link>
            </div>
        })}
    </section>
}

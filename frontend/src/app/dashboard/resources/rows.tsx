import Link from 'next/link'
import { Box, CodeXml, GitBranch, Monitor, Server, ChevronRight } from 'lucide-react'
import type { Resource } from './inventory'

const icons = { Host: Server, VM: Monitor, Container: Box, Repository: GitBranch, Workspace: CodeXml }

export function Rows({items}: {items: Resource[]}) {
    return <ul>{items.map(item=>{
        const Icon = icons[item.kind]
        return <li key={item.href}>
            <Link prefetch={false} href={item.href}
                className='group flex items-center gap-3 rounded-xl px-2 py-3 text-sm hover:bg-ui-panel'>
                <Icon className='size-4 shrink-0 text-ui-muted group-hover:text-ui-text'/>
                <div className='min-w-0 flex-1'>
                    <div className='truncate font-medium'>{item.name}</div>
                    <div className='truncate text-xs text-ui-muted'>{[item.kind,item.detail].filter(Boolean).join(' · ')}</div>
                </div>
                <span className='text-xs capitalize text-ui-muted'>
                    {item.status || (item.updated ? new Date(item.updated).toLocaleDateString('en-GB',
                        {day:'numeric',month:'short',timeZone:'UTC'}) : '')}
                </span>
                <ChevronRight className='size-4 text-ui-muted'/>
            </Link>
        </li>
    })}</ul>
}

import { ChevronDown, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export default function ReportRow({ icon: Icon, title, count, children }: {
    icon: LucideIcon
    title: string
    count: number
    children: ReactNode
}) {
    if (!count) return null
    return <details className='group/row min-w-0 border-t border-ui-border'>
        <summary className='flex min-h-13 cursor-pointer list-none items-center gap-3 text-sm font-medium hover:text-ui-primary'>
            <Icon aria-hidden className='size-4 shrink-0' />
            {title}
            <span className='ml-auto text-xs tabular-nums text-ui-muted'>{count}</span>
            <ChevronDown aria-hidden className='size-4 text-ui-muted group-open/row:rotate-180' />
        </summary>
        <div className='min-w-0 pb-4'>{children}</div>
    </details>
}

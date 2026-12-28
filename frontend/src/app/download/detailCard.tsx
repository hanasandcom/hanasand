import { CodeXml, FileText, Fingerprint, Package, Plus, Tag } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'

const icons = { notes: FileText, checksum: Fingerprint, source: CodeXml, nix: Package, version: Tag }

type Props = {
    kind: keyof typeof icons
    label: ReactNode
    children: ReactNode
    onToggle?: ComponentProps<'details'>['onToggle']
}

export default function DetailCard({ kind, label, children, onToggle }: Props) {
    const Icon = icons[kind]
    return (
        <details onToggle={onToggle}
            className='group mt-3 min-w-0 rounded-xl border border-ui-border bg-ui-canvas text-sm transition-colors hover:border-ui-muted open:border-ui-muted'>
            <summary className='flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl p-3 font-medium focus-visible:outline-2 [&::-webkit-details-marker]:hidden'>
                <span className='grid size-8 shrink-0 place-items-center rounded-lg bg-ui-panel text-ui-text'>
                    <Icon size={17} aria-hidden />
                </span>
                <span className='flex flex-1 flex-wrap items-center gap-x-4 gap-y-1'>{label}</span>
                <Plus size={16} aria-hidden className='shrink-0 text-ui-muted transition-transform group-open:rotate-45 motion-reduce:transition-none' />
            </summary>
            <div className='mx-4 border-t border-ui-border pb-4 pt-3 leading-6 text-ui-muted'>{children}</div>
        </details>
    )
}

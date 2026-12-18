'use client'

import Link from 'next/link'
import { ArrowUpRight, Compass } from 'lucide-react'

const destinationPaths = {
    chat: '/ai',
    control: '/system',
    dashboard: '/dashboard',
    workspace: '/projects',
    ide: '/studio',
    mail: '/mail',
    documents: '/content/articles',
    images: '/gallery',
    infrastructure: '/vms',
    updates: '/system/updates',
    settings: '/dashboard/system',
} as const

export function NavigationArtifacts({ artifacts }: { artifacts: AIArtifact[] }) {
    const items = artifacts.flatMap((artifact, index) => {
        if (artifact.kind !== 'app_navigation' || !artifact.data) return []
        const destination = artifact.data.destination
        if (typeof destination !== 'string' || !Object.prototype.hasOwnProperty.call(destinationPaths, destination)) return []
        const target = destinationPaths[destination as keyof typeof destinationPaths]
        const title = typeof artifact.data.label === 'string' ? artifact.data.label.slice(0, 100) : artifact.title || 'Open page'
        return [{ id: `${index}-${destination}`, path: target, title }]
    })
    if (!items.length) return null
    return <section aria-label='Suggested app pages' className='mt-3 space-y-2'>
        {items.map((item) => <Link
            key={item.id}
            href={item.path}
            className={[
                'flex items-center justify-between gap-3 rounded-xl border border-ui-border',
                'bg-ui-raised px-3 py-2.5 text-sm hover:border-ui-primary/50',
            ].join(' ')}
        >
            <span className='flex min-w-0 items-center gap-2 text-ui-text'>
                <Compass className='h-4 w-4 shrink-0 text-ui-primary' />
                <span className='truncate'>{item.title}</span>
            </span>
            <ArrowUpRight className='h-4 w-4 shrink-0 text-ui-muted' />
        </Link>)}
    </section>
}

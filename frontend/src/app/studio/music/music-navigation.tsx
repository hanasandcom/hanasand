'use client'

import { Archive } from 'lucide-react'

export type MusicSection = 'drafts' | 'music' | 'effects' | 'archived'
const sections: { id: MusicSection; label: string }[] = [
    { id: 'drafts', label: 'Drafts' },
    { id: 'music', label: 'Music' },
    { id: 'effects', label: 'Sound effects' },
]

export default function MusicNavigation({
    section,
    onChange,
}: {
    section: MusicSection
    onChange: (section: MusicSection) => void
}) {
    return (
        <nav
            aria-label='Music library'
            className='mb-4 flex shrink-0 items-center justify-between border-b border-ui-border'
        >
            <div className='flex gap-1 overflow-x-auto'>
                {sections.map(item => (
                    <button
                        key={item.id}
                        type='button'
                        onClick={() => onChange(item.id)}
                        aria-pressed={section === item.id}
                        className={[
                            'relative whitespace-nowrap px-4 py-3 text-sm transition',
                            section === item.id
                                ? 'font-semibold text-ui-text'
                                : 'text-ui-muted hover:text-ui-text',
                        ].join(' ')}
                    >
                        {item.label}
                        {section === item.id && (
                            <span className='absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-ui-primary' />
                        )}
                    </button>
                ))}
            </div>
            <button
                type='button'
                onClick={() => onChange('archived')}
                aria-label='Archive'
                aria-pressed={section === 'archived'}
                title='Archive'
                className={[
                    'grid h-9 w-9 shrink-0 place-items-center rounded-full transition',
                    section === 'archived'
                        ? 'bg-ui-primary/10 text-ui-primary'
                        : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text',
                ].join(' ')}
            >
                <Archive className='h-4 w-4' />
            </button>
        </nav>
    )
}

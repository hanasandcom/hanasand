type MainSection = 'repositories' | 'browsers' | 'terminals' | 'other'

const sections: Array<[MainSection, string]> = [
    ['repositories', 'Repositories'],
    ['browsers', 'Browsers'],
    ['terminals', 'Terminals'],
    ['other', 'Other'],
]

export function WorkspaceMainTabs({ section, onChange, onClose }: {
    section: MainSection
    onChange: (section: MainSection) => void
    onClose: () => void
}) {
    return <>
        <div className='flex shrink-0 items-center justify-between gap-2 lg:hidden'>
            <h2 className='text-sm font-semibold text-ui-text'>{sections.find(([value]) => value === section)?.[1]}</h2>
            <button
                type='button'
                onClick={onClose}
                aria-label='Close tools panel'
                className='grid h-8 w-8 place-items-center rounded-lg text-ui-muted hover:bg-ui-panel hover:text-ui-text'
            >
                <span aria-hidden='true'>×</span>
            </button>
        </div>
        <nav
            aria-label='AI tools'
            role='tablist'
            className='grid shrink-0 grid-cols-4 gap-1 rounded-lg bg-ui-panel p-1 outline outline-ui-border'
        >
            {sections.map(([value, label], index) => <button
                key={value}
                id={`ai-tools-tab-${value}`}
                type='button'
                role='tab'
                aria-selected={section === value}
                aria-controls='ai-tools-panel-content'
                tabIndex={section === value ? 0 : -1}
                onClick={() => onChange(value)}
                onKeyDown={event => {
                    const next = nextTabIndex(event.key, index, sections.length)
                    if (next !== index) {
                        event.preventDefault()
                        onChange(sections[next][0])
                    }
                }}
                className={[
                    'min-w-0 rounded-md px-1 py-2 text-[11px] font-medium transition-colors',
                    section === value ? 'bg-ui-raised text-ui-text' : 'text-ui-muted hover:text-ui-text',
                ].join(' ')}
            >
                {label}
            </button>)}
        </nav>
    </>
}

export function nextTabIndex(key: string, index: number, length: number) {
    if (key === 'ArrowRight') return (index + 1) % length
    if (key === 'ArrowLeft') return (index - 1 + length) % length
    if (key === 'Home') return 0
    if (key === 'End') return length - 1
    return index
}

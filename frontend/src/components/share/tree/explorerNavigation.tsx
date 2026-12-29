import { Files, Search, X } from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'
import SidebarTooltip from '../sidebarTooltip'

type ExplorerNavigationProps = {
    activePanel: 'files' | 'search'
    setActivePanel: Dispatch<SetStateAction<'files' | 'search'>>
    setShowExplorer: Dispatch<SetStateAction<boolean>>
}

export function ExplorerNavigation({
    activePanel,
    setActivePanel,
    setShowExplorer,
}: ExplorerNavigationProps) {

    return (
        <nav className='relative z-50 flex h-full w-10 shrink-0 flex-col items-center gap-2 overflow-visible rounded-lg border border-ui-border bg-ui-panel/95 p-1 shadow-lg shadow-ui-canvas/10 backdrop-blur-md md:bg-ui-panel/90'>
            <SidebarTooltip label='Close'>
                <button type='button' aria-label='Close left sidebar' onClick={() => setShowExplorer(false)} className='grid size-8 place-items-center rounded-lg text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'>
                    <X className='size-4' />
                </button>
            </SidebarTooltip>
            <SidebarTooltip label='Files'>
                <button
                    type='button'
                    aria-label='Files'
                    onClick={() => {
                        if (activePanel === 'files') {
                            setShowExplorer(false)
                            return
                        }
                        setActivePanel('files')
                    }}
                    className={`grid size-8 place-items-center rounded-lg transition ${activePanel === 'files' ? 'bg-ui-primary/10 text-ui-primary hover:bg-ui-primary/15' : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text'}`}
                >
                    <Files className='size-4' />
                </button>
            </SidebarTooltip>
            <SidebarTooltip label='Search'>
                <button
                    type='button'
                    aria-label='Search and replace'
                    onClick={() => {
                        if (activePanel === 'search') {
                            setShowExplorer(false)
                            return
                        }
                        setActivePanel('search')
                    }}
                    className={`grid size-8 place-items-center rounded-lg transition ${activePanel === 'search' ? 'bg-ui-primary/10 text-ui-primary hover:bg-ui-primary/15' : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text'}`}
                >
                    <Search className='size-4' />
                </button>
            </SidebarTooltip>
        </nav>
    )
}

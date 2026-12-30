import Link from 'next/link'
import { ArrowLeft, Bookmark, RefreshCw, MessageCircle } from 'lucide-react'

export default function ActorToolbar({ saved, save, refresh, error }: {
    saved: boolean
    save: () => void
    refresh: () => void
    error: string
}) {
    const action = 'grid size-10 place-items-center rounded-lg hover:bg-ui-raised hover:text-ui-text'
    return <div>
        <nav className='flex flex-wrap items-center text-sm text-ui-muted'>
            <Link href='/ti' className='mr-auto flex items-center gap-2 hover:text-ui-text'>
                <ArrowLeft className='size-4' /> Threat search
            </Link>
            <button type='button' className={action} onClick={refresh} aria-label='Refresh profile'>
                <RefreshCw className='size-4' />
            </button>
            <button type='button' className={action} onClick={save} aria-label={saved ? 'Search saved' : 'Save search'} disabled={saved}>
                <Bookmark className={saved ? 'size-4 fill-current' : 'size-4'} />
            </button>
            <button type='button' className={action + ' ti-support-trigger'} aria-label='Open support assistant'
                onClick={() => window.dispatchEvent(new Event('hanasand:open-support'))}>
                <MessageCircle className='size-4'/>
            </button>
        </nav>
        {error && <p role='alert'>{error}</p>}
    </div>
}

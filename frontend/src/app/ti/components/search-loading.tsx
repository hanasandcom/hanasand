import { Loader2 } from 'lucide-react'

export default function SearchLoading({ query }: { query: string }) {
    return <section data-ti-search-loading='true' className='mx-auto w-full min-w-0 max-w-3xl py-5'>
        <div role='status' aria-live='polite' className='flex items-center gap-2 text-sm text-ui-muted'>
            <Loader2 aria-hidden='true' className='size-4 shrink-0 text-ui-primary motion-safe:animate-spin' />
            <span className='truncate'>Searching {query ? `“${query}”` : 'threat intelligence'}…</span>
        </div>
        <div aria-hidden='true' className='mt-6 motion-safe:animate-pulse'>
            <div className='h-8 w-2/5 max-w-56 rounded-lg bg-ui-text/10' />
            <div className='mt-5 grid max-w-2xl gap-3'>
                {['w-full', 'w-5/6', 'w-2/3'].map(w => <div key={w} className={w + ' h-3 rounded-full bg-ui-text/5'} />)}
            </div>
            <div className='mt-8 mb-3 h-4 w-32 rounded-full bg-ui-text/10' />
            {[62, 44, 53].map(width => <div key={width} className='flex h-14 items-center gap-4 border-t border-ui-border/70'>
                <div className='h-3 w-16 rounded-full bg-ui-text/10' />
                <div style={{ width: width + '%' }} className='h-3 rounded-full bg-ui-text/5' />
                <div className='ml-auto size-4 shrink-0 rounded bg-ui-text/10' />
            </div>)}
        </div>
    </section>
}

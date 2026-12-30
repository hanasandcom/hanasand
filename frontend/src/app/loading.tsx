export default function Loading() {
    return <div role='status' aria-busy='true' aria-label='Loading page'
        className='mx-auto max-w-4xl space-y-6 px-5 py-12 motion-safe:animate-pulse'>
        <div aria-hidden className='h-8 w-2/5 rounded-lg bg-ui-raised'/>
        <div aria-hidden className='h-12 rounded-xl border border-ui-border bg-ui-panel'/>
        <div aria-hidden className='space-y-5 border-t border-ui-border pt-6'>
            {['w-3/5','w-2/5','w-1/2','w-1/3'].map(width=><div key={width} className='flex items-center gap-4'>
                <div className='size-6 rounded-md bg-ui-raised'/>
                <div className={width+' h-3 rounded-full bg-ui-raised'}/>
                <div className='ml-auto h-3 w-12 rounded-full bg-ui-panel'/>
            </div>)}
        </div>
    </div>
}

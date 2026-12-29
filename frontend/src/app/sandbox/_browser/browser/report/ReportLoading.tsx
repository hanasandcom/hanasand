export function ReportLoading(){
    return <main role='status' aria-label='Loading browser report' className='min-h-full bg-ui-canvas px-4 py-6 sm:px-6 sm:py-10'>
        <div aria-hidden='true' className='mx-auto max-w-2xl motion-safe:animate-pulse'>
            <div className='flex h-9 items-center gap-3'>
                <div className='mr-auto h-3 w-20 rounded-full bg-ui-text/10'/>
                {[1,2,3,4,5].map(i=><span key={i} className='size-4 rounded-full bg-ui-text/10'/>)}
            </div>
            <div className='mt-7 h-8 w-36 rounded-lg bg-ui-text/10'/>
            <div className='mt-4 h-3 w-44 rounded-full bg-ui-text/5'/>
            <div className='my-7 h-4 w-40 rounded-full bg-ui-text/10'/>
            {[32,44,24].map(w=><div key={w} className='flex h-12 items-center gap-3 border-t border-ui-border/60'>
                <div className='size-4 rounded bg-ui-text/10'/><div className='h-3 rounded-full bg-ui-text/5' style={{width:w+'%'}}/>
            </div>)}
        </div>
    </main>
}

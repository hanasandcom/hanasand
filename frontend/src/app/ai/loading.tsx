export default function LoadingAIWorkspace() {
    return <main className='enterprise-console h-full min-h-0 bg-ui-canvas text-ui-text'>
        <div className='flex h-full min-h-0 gap-3 p-3'>
            <aside aria-hidden='true' className='hidden w-56 shrink-0 rounded-lg bg-ui-panel p-4 lg:block'>
                <div className='h-9 w-32 animate-pulse rounded-md bg-ui-raised' />
                <div className='mt-5 grid gap-3'>
                    <div className='h-10 animate-pulse rounded-md bg-ui-raised' />
                    <div className='h-10 animate-pulse rounded-md bg-ui-raised' />
                    <div className='h-10 animate-pulse rounded-md bg-ui-raised' />
                </div>
            </aside>
            <section aria-label='Loading Hanasand GPT' className='flex min-w-0 flex-1 flex-col items-center justify-center gap-4'>
                <p role='status' className='text-sm text-ui-muted'>Loading your workspace…</p>
                <div aria-hidden='true' className='w-full max-w-3xl rounded-2xl bg-ui-panel p-5'>
                    <div className='h-5 w-2/3 animate-pulse rounded bg-ui-raised' />
                    <div className='mt-3 h-5 w-1/2 animate-pulse rounded bg-ui-raised' />
                </div>
                <div
                    aria-hidden='true'
                    className='mt-auto h-28 w-full max-w-5xl animate-pulse rounded-3xl border border-ui-border bg-ui-panel'
                />
            </section>
        </div>
    </main>
}

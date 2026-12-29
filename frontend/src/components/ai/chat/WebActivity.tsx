export function WebActivity({ data, failed }: { data?: GptSocketMessage['webActivity'], failed: boolean }) {
    const results = Array.isArray(data?.results) ? data.results.slice(0, 12) : []
    return <div className='grid min-w-0 gap-2'>
        {typeof data?.query === 'string' && <div className='font-medium text-ui-text'>{data.query}</div>}
        {(failed || data?.error) && <div className='text-ui-warning'>
            {typeof data?.error === 'string' && data.error ? data.error : 'No error details were recorded for this call.'}
        </div>}
        {!failed && !results.length && <div>No results found.</div>}
        {results.map((row, i) => {
            if (typeof row?.url !== 'string') return null
            let url: URL
            try { url = new URL(row.url) } catch { return null }
            if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null
            return <div key={i} className='border-t border-ui-border pt-2'>
                <a className='font-medium text-ui-text hover:underline' href={url.href} target='_blank' rel='noopener noreferrer'>
                    {typeof row.title === 'string' && row.title || url.hostname}
                </a>
                <div className='text-[11px]'>{url.hostname} · {row.read ? 'Page text' : 'Search snippet'}</div>
                {typeof row.excerpt === 'string' && <p className='mt-1'>{row.excerpt}</p>}
            </div>
        })}
    </div>
}

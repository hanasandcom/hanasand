import { useEffect, useState } from 'react'
import { Check, Globe, LoaderCircle, LockKeyhole, ShieldAlert } from 'lucide-react'

type Props = { view: number }
type Lookup = { path: string, title: string, status: number, redirected: boolean }

export function Sandbox({ view, setTarget }: Props & { setTarget: (path: string) => void }) {
    const [path, choose] = useState('/')
    const [attempt, retry] = useState(0)
    const [result, setResult] = useState<Lookup>()
    const [error, fail] = useState(false)
    const started = view > 0
    useEffect(() => {
        if (!started) return
        const controller = new AbortController()
        async function lookup() {
            try {
                const response = await fetch(path, { credentials: 'omit', cache: 'no-store', signal: controller.signal })
                const html = await response.text()
                const title = html.match(/<title>([^<]*)<\/title>/i)?.[1].replaceAll('&amp;', '&') || 'No page title'
                if (!controller.signal.aborted) setResult({ path: new URL(response.url).pathname, title, status: response.status, redirected: response.redirected })
            } catch {
                if (!controller.signal.aborted) fail(true)
            }
        }
        void lookup()
        return () => controller.abort()
    }, [started, path, attempt])
    function reset() { setResult(undefined); fail(false); retry(attempt + 1) }
    return (
        <div className='grid gap-4'>
            <div className='flex flex-wrap gap-3'>
                {['/', '/sandbox', '/developers'].map(url => (
                    <button key={url} className='min-h-9 text-ui-muted aria-pressed:text-ui-text aria-pressed:underline underline-offset-4'
                        aria-pressed={url === path} onClick={() => { choose(url); setTarget(url); reset() }}>{url === '/' ? 'Home' : url.slice(1)}</button>
                ))}
            </div>
            <div className='flex items-center gap-2 rounded-lg border border-ui-border bg-ui-canvas p-3 font-mono'>
                <Globe size={16} className='shrink-0' /><span data-type={view === 0 ? '' : undefined}>hanasand.com{path}</span>
            </div>
            {!started ? <p>Choose Browse to fetch the public page.</p> : error ? <button onClick={reset}>Lookup failed · Retry</button> :
                !result || view === 1 ? <div className='grid gap-2'>
                    <p className='font-mono'>{result ? 'Received HTML · Reading page title' : 'Fetching page…'}</p>
                    <div className='h-1 bg-ui-raised'><div data-progress className='h-full bg-ui-danger' /></div>
                    {result && <p>HTTP {result.status} · Open Report for details</p>}
                </div> : <div className='grid gap-2'>
                    <p className='font-mono text-ui-muted'>HTTP {result.status} · {result.redirected ? 'Redirected to ' + result.path : 'No redirect'}</p>
                    <strong>{result.title}</strong>
                    <button className='min-h-9 justify-self-start hover:underline' onClick={reset}>Check again ↻</button>
                </div>}
            <p className='text-xs text-ui-muted'>Public page check · Open Sandbox for an isolated session.</p>
        </div>
    )
}

export function Password({ view }: Props) {
    const [match, setMatch] = useState(true)
    const Icon = match ? ShieldAlert : Check
    return (
        <div className='grid gap-4'>
            <div className='flex gap-4'>
                {['Leaked sample', 'Unique sample'].map((label, i) => (
                    <button key={label} aria-pressed={match === !i} onClick={() => setMatch(!i)}
                        className='min-h-9 text-ui-muted aria-pressed:text-ui-text aria-pressed:underline underline-offset-4'>{label}</button>
                ))}
            </div>
            <div className='flex items-center gap-3 rounded-xl border border-ui-border bg-ui-canvas p-4'>
                <LockKeyhole size={17} aria-hidden />
                <span className='font-mono text-base tracking-widest' data-type={view === 0 ? '' : undefined} aria-label='Masked sample'>{'•'.repeat(match ? 8 : 14)}</span>
            </div>
            {view === 0 ? <p className='text-ui-muted'>Sample password · No personal input</p> : view === 1 ? (
                <div className='grid gap-3'>
                    <p className='flex items-center gap-2'><LoaderCircle className='motion-safe:animate-spin' size={16} />Searching sample breach records…</p>
                    <div className='h-1 bg-ui-raised'><div data-progress className='h-full bg-ui-danger' /></div>
                </div>
            ) : (
                <div className='flex items-start gap-3'>
                    <Icon className={match ? 'shrink-0 text-ui-danger' : 'shrink-0'} size={20} />
                    <div><strong>{match ? 'Found in a leak' : 'No match in this sample'}</strong>
                        <p className='mt-1 text-ui-muted'>{match ? 'Change it everywhere you used it.' : 'Keep this password unique to one account.'}</p>
                    </div>
                </div>
            )}
        </div>
    )
}

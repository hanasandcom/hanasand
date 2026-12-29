import { BrowserControl } from './browserControls'
import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Plus, RotateCw, X } from 'lucide-react'
import type { BrowserPage, LiveBrowser } from '../workbench/liveBrowser'

export function addressTarget(value: string) {
    const raw = value.trim()
    if (!raw || raw.length > 2048 || /\s/.test(raw)) return
    try {
        const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw)
        if (url.hostname.includes('.') && !url.username && !url.password && !url.port && url.href.length <= 2048) return url.href
    } catch { return }
}

type Props = { startAdding: boolean, onStarted: () => void, page: BrowserPage, send: LiveBrowser['send'], full: boolean, onAdd: () => void }
export function BrowserToolbar({ startAdding, onStarted, page, send, full, onAdd }: Props) {
    const [adding, setAdding] = useState(startAdding)
    const [draft, edit] = useState<string | undefined>(startAdding ? '' : undefined)
    const [error, setError] = useState('')
    const address = useRef<HTMLInputElement>(null)
    const reset = () => { setAdding(false); edit(undefined); setError('') }
    const style = 'grid size-8 shrink-0 place-items-center rounded-full text-ui-muted hover:bg-ui-text/10 hover:text-ui-text'
    const navigation = [['back', 'Back', ArrowLeft], ['forward', 'Forward', ArrowRight], ['reload', 'Reload', RotateCw]] as const
    return <>
        <form className='mb-2 flex min-w-0 items-center gap-0.5' onSubmit={event => {
            event.preventDefault()
            const url = addressTarget(address.current?.value || '')
            if (!url) return setError('Enter a website address.')
            if (!send(page, { type: adding ? 'new_tab' : 'navigate', url })) return setError('Browser disconnected.')
            if (adding) onAdd()
            reset()
            address.current?.blur()
        }}>
            {!adding && navigation.map(([type, label, Icon]) =>
                <button key={type} type='button' title={label} aria-label={label} className={style}
                    onClick={() => { reset(); send(page, { type }) }}><Icon size={15} /></button>)}
            <input autoFocus={startAdding} ref={address} type='text' inputMode='url' autoComplete='off' spellCheck={false}
                aria-label={adding ? 'New tab address' : 'Address'} placeholder='Enter a website address'
                onFocus={event => { if (startAdding) onStarted(); event.target.select() }} onChange={event => edit(event.target.value)}
                value={draft ?? page.url ?? page.host} onKeyDown={event => {
                    if (event.key !== 'Escape') return
                    event.preventDefault()
                    event.stopPropagation()
                    reset()
                    event.currentTarget.blur()
                }}
                className='mx-1 h-8 w-0 min-w-0 flex-1 rounded-full bg-ui-canvas px-3 text-xs text-ui-text focus:ring-1 focus:ring-ui-border' />
            {!adding && !page.manual && <BrowserControl page={page} send={send} />}
            {draft !== undefined && <button type='submit' aria-label='Go' className={style}><ArrowRight size={15} /></button>}
            {adding ? <button type='button' className={style} onClick={reset} aria-label='Cancel new tab'><X size={15} /></button>
                : <button type='button' className={style} disabled={full} aria-label='New tab'
                    title={full ? 'Five tabs open' : 'New tab'} onClick={() => {
                        setAdding(true)
                        edit('')
                        setError('')
                        address.current?.focus()
                    }}><Plus size={17} /></button>}
        </form>
        {(error || page.notice) && <p role='alert' className='mb-2 px-2 text-xs text-ui-muted'>{error || page.notice}</p>}
    </>
}

'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Archive, ArrowLeft, ChevronDown, Ellipsis, Mail, MailOpen, Star, Trash2 } from 'lucide-react'
import { useMailUiApi, type MailUiApi } from '../api.js'
import type { MailMessage, MailOverview } from '../types.js'
import { formatDate, formatMailboxAddress, toolbarButton } from './utils.js'
import { sendReactionOnce } from './sendReactionOnce.js'
import { ReaderTranslation } from './readerTranslation.js'

type Props = {
    message: MailMessage
    overview: MailOverview
    back: () => void
    reply: (action: 'reply' | 'replyAll' | 'forward') => void
    action: (id: string, action: 'read' | 'unread' | 'archive' | 'trash' | 'flag' | 'unflag' | 'junk' | 'ham') => void
    refresh: () => void
    children: ReactNode
    light: boolean
    toggleLight: () => void
}

export function ReaderControls({ message, overview, back, reply, action, refresh, children, light, toggleLight }: Props) {
    const api = useMailUiApi()
    const user = overview.mailboxUser
    const id = message.id
    const [notice, setNotice] = useState('')
    const [menu, setMenu] = useState('')
    const [details, setDetails] = useState(false)
    const [fit, setFit] = useState(true)
    const info = useRef<HTMLDialogElement>(null)
    const [reactions, setReactions] = useState<Awaited<ReturnType<MailUiApi['reactions']>>>()
    const [busy, setBusy] = useState(false)
    const canSend = overview.actor.canSend !== false
    const forward = typeof navigator !== 'undefined' && /^(nb|no|nn)/.test(navigator.language) ? 'Videresend' : 'Forward'
    const security = message.transportSecurity
    const encrypted = security?.status === 'encrypted'
    const folder = overview.mailboxes.find(item => item.id === overview.selectedMailboxId)
    useEffect(() => {
        let current = true
        void api.reactions(user, id).then(value => { if (current) setReactions(value) }).catch(() => {
            if (current) setNotice('Reactions unavailable.')
        })
        return () => { current = false }
    }, [api, user, id])
    useEffect(() => {
        const close = (event: PointerEvent) => {
            if (!(event.target instanceof Element && event.target.closest('[data-reader-menu]'))) setMenu('')
        }
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu('') }
        document.addEventListener('pointerdown', close)
        document.addEventListener('keydown', escape)
        return () => {
            document.removeEventListener('pointerdown', close)
            document.removeEventListener('keydown', escape)
        }
    }, [])
    async function perform(work: () => Promise<unknown>, success = '', moved = false) {
        if (busy) return
        setBusy(true)
        setNotice('')
        setMenu('')
        try {
            await work()
            setNotice(success)
            if (moved) refresh()
        } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Mail action failed.') }
        finally { setBusy(false) }
    }
    function change(body: Parameters<MailUiApi['messageAction']>[1], success: string, moved = false) {
        void perform(() => api.messageAction(id, { ...body, mailboxUser: user }), success, moved)
    }
    const pending = useRef(new Set<string>())
    function react(emoji: string) {
        if (!canSend || !reactions || busy) return
        void perform(async () => {
            const result = await sendReactionOnce(pending.current, reactions, emoji, () => api.react(user, id, emoji, true))
            if (result) setReactions(result)
        }, 'Reaction saved.')
    }
    const toggle = (name: string) => setMenu(menu === name ? '' : name)
    const item = 'block w-full rounded-md px-3 py-2 text-left hover:bg-ui-raised disabled:opacity-50'
    const reactionsBar = <div className='flex flex-wrap gap-1' data-reader-menu>
        <span className='w-full text-xs text-ui-muted'>Choosing an emoji sends a reply to the sender.</span>
        {['👍', '❤️', '😂', '😮', '🙏'].map(emoji => <button key={emoji}
            disabled={busy || !canSend || !reactions || reactions.mine.includes(emoji)}
            aria-pressed={reactions?.mine.includes(emoji)} className='rounded-full px-2 py-1 aria-pressed:bg-ui-primary/20'
            onClick={() => react(emoji)}>{emoji} {reactions?.counts[emoji] || ''}</button>)}
    </div>
    const more = (name: string) => <div className='relative' data-reader-menu>
        <button aria-label={name + ' options'} aria-expanded={menu === name} className={toolbarButton} onClick={() => toggle(name)}>
            <Ellipsis size={18} />
        </button>
        {menu === name && <div className={'absolute right-0 z-30 mt-1 max-h-[50vh] w-60 overflow-y-auto rounded-xl '
            + 'border border-ui-border bg-ui-panel p-2 text-sm text-ui-text shadow-xl'}>
            {name === 'Message' ? <>
                <select className={item} aria-label='Move to folder' defaultValue='' onChange={event => {
                    if (event.target.value) change({ action: 'move', targetMailboxId: event.target.value }, '', true)
                }}>
                    <option value=''>Move to…</option>
                    {overview.mailboxes.filter(box => box.id !== folder?.id).map(box =>
                        <option key={box.id} value={box.id}>{box.name}</option>)}
                </select>
                <button className={item} onClick={() => {
                    const labelName = window.prompt('Label name')?.trim()
                    if (labelName) change({ action: 'label', labelName }, 'Label added.')
                }}>Add label</button>
                <button className={item} onClick={() => change({ action: 'unimportant' }, 'Marked unimportant.')}>Mark unimportant</button>
                <button className={item} onClick={() => {
                    const snoozedUntil = new Date(Date.now() + 86400000).toISOString()
                    change({ action: 'snooze', snoozedUntil, targetMailboxId: folder?.id }, '', true)
                }}>Snooze for one day</button>
                <button className={item} onClick={() => void perform(() => api.remind(user, id), 'Added to Mail reminders.')}>
                    Add to reminders
                </button>
                <button className={item} onClick={() => { toggleLight(); setMenu('') }}>
                    {light ? 'Use system theme' : 'Light theme'}</button>
                <button className={item} onClick={() => { setFit(!fit); setMenu('') }}>{fit ? 'Undo auto-fit' : 'Auto-fit'}</button>
            </> : <>
                <button className={item} disabled={!canSend} onClick={() => reply('reply')}>Reply</button>
                <button className={item} disabled={!canSend} onClick={() => reply('replyAll')}>Reply all</button>
                <button className={item} disabled={!canSend} onClick={() => reply('forward')}>{forward}</button>
            </>}
            <button className={item} onClick={() => { setMenu(''); requestAnimationFrame(() => window.print()) }}>Print</button>
            <button className={item} onClick={() => {
                if (window.confirm('Move this and future mail from this sender to Junk?')) change({ action: 'ignore' }, '', true)
            }}>{name === 'Message' ? 'Ignore sender' : 'Block sender'}</button>
            <button className={item} onClick={() => action(id, message.isJunk ? 'ham' : 'junk')}>
                {message.isJunk ? 'Not spam' : 'Report spam'}
            </button>
            <button className={item} onClick={() => {
                if (window.confirm('Report this message for illegal content?')) change({ action: 'report-illegal' }, 'Report submitted.')
            }}>Report illegal content</button>
        </div>}
    </div>
    return <>
        <div className='sticky top-0 z-20 flex items-center gap-2 bg-ui-panel py-2 print:hidden'>
            <button className={toolbarButton + ' mr-auto'} aria-label='Back' onClick={back}><ArrowLeft size={18} /></button>
            <button className={toolbarButton} aria-label='Archive' onClick={() => action(id, 'archive')}><Archive size={18} /></button>
            <button className={toolbarButton} aria-label='Delete' onClick={() => action(id, 'trash')}><Trash2 size={18} /></button>
            <button className={toolbarButton} aria-label={message.isRead ? 'Mark unread' : 'Mark read'}
                onClick={() => action(id, message.isRead ? 'unread' : 'read')}>{message.isRead ?
                    <Mail size={18} /> : <MailOpen size={18} />}</button>
            {more('Message')}
        </div>
        <header className='flex items-center gap-3'>
            <h2 className='min-w-0 flex-1 wrap-anywhere text-xl font-semibold'>{message.subject || 'No subject'}</h2>
            <span className='text-xs text-ui-muted'>{folder?.name}</span>
            <button aria-label='Star' aria-pressed={message.isFlagged} onClick={() => action(id, message.isFlagged ? 'unflag' : 'flag')}>
                <Star size={19} fill={message.isFlagged ? 'currentColor' : 'none'} />
            </button>
        </header>
        <div className='flex flex-wrap items-center gap-2 rounded-xl bg-ui-raised p-3 text-sm'>
            <div className='min-w-0 flex-1'>
                <strong>{message.from.map(formatMailboxAddress).join(', ')}</strong>
                <p className='text-xs text-ui-muted'>{formatDate(message.receivedAt, true)}</p>
                <button className='flex items-center gap-1' aria-expanded={details} onClick={() => setDetails(!details)}>
                    To {message.to.map(formatMailboxAddress).join(', ')} <ChevronDown size={16} />
                </button>
            </div>
            <button data-reader-menu aria-label='React' onClick={() => toggle('emoji')}>☺</button>
            <button disabled={!canSend} onClick={() => reply('forward')}>{forward}</button>
            {more('Sender')}
            {menu === 'emoji' && reactionsBar}
            {details && <div className='w-full space-y-1 border-t border-ui-border pt-2'>
                <p>From {message.from.map(formatMailboxAddress).join(', ')}</p>
                <p>Reply-to {(message.replyTo?.length ? message.replyTo : message.from).map(formatMailboxAddress).join(', ')}</p>
                <p>To {message.to.map(formatMailboxAddress).join(', ')}</p>
                {!!message.cc.length && <p>CC {message.cc.map(formatMailboxAddress).join(', ')}</p>}
                <p>Date {new Date(message.receivedAt).toLocaleString()}</p>
                <p>Encryption · {encrypted ? security.protocol || 'TLS' : 'Not reported'}
                    <button onClick={() => info.current?.showModal()}>Find out more</button></p>
            </div>}
        </div>
        <dialog ref={info} className='m-auto max-w-sm rounded-xl bg-ui-panel p-5 text-ui-text backdrop:bg-black/60'>
            <p> {encrypted ? 'Encrypted in transit using ' + [security.protocol, security.cipher].filter(Boolean).join(' · ')
                : 'The mailbox does not report whether this message was encrypted in transit.'}</p>
            <button onClick={() => info.current?.close()}>Close</button>
        </dialog>
        {notice && <p role='status'>{notice}</p>}
        <ReaderTranslation user={user} id={id} sender={message.from[0]?.email || id} />
        <div className={'flex flex-1 flex-col gap-2 overflow-x-auto ' + (fit ? '[&_iframe]:w-full' : '[&_iframe]:min-w-[980px]')}>
            {children}
        </div>
        <footer className='sticky bottom-0 flex flex-wrap items-center gap-2 bg-ui-panel py-2 print:hidden'>
            <button className={toolbarButton} disabled={!canSend} onClick={() => reply('reply')}>Reply</button>
            <button className={toolbarButton} disabled={!canSend} onClick={() => reply('forward')}>{forward}</button>
            {reactionsBar}
        </footer>
    </>
}

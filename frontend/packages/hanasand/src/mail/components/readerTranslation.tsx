'use client'

import { useRef, useState } from 'react'
import { useMailUiApi } from '../api.js'
import { toolbarButton } from './utils.js'

export function ReaderTranslation({ user, id, sender }: { user: string, id: string, sender: string }) {
    const api = useMailUiApi()
    const info = useRef<HTMLDialogElement>(null)
    const storageKey = JSON.stringify(['mail-never-translate', user, sender])
    const [closed, setClosed] = useState(() => {
        try { return localStorage.getItem(storageKey) === '1' } catch { return false }
    })
    const [text, setText] = useState('')
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [language, setLanguage] = useState(() => {
        const locale = typeof navigator === 'undefined' ? 'en' : navigator.language.split('-')[0]
        return ['no', 'nb', 'nn'].includes(locale) ? 'nb' : locale === 'es' ? 'es' : 'en'
    })
    if (closed) return null
    async function translate() {
        setBusy(true)
        setError('')
        try { setText((await api.translate(user, id, language)).translated) }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'Translation unavailable.') }
        finally { setBusy(false) }
    }
    return <>
        <div className='flex flex-wrap items-center justify-center gap-2 rounded-lg bg-ui-raised p-2 text-sm'>
            <button disabled={busy} onClick={() => void translate()}>{busy ? 'Translating…' : 'Translate to'}</button>
            <select aria-label='Translation language' className='bg-ui-panel' value={language} disabled={busy}
                onChange={event => { setLanguage(event.target.value); setText('') }}>
                <option value='en'>English</option><option value='nb'>Norsk bokmål</option><option value='es'>Español</option>
            </select>
            <button aria-label='Translation information' onClick={() => info.current?.showModal()}>ⓘ</button>
            <button onClick={() => {
                try { localStorage.setItem(storageKey, '1') } catch { /* Session only. */ }
                setClosed(true)
            }}>Never for this sender</button>
            <button aria-label='Close translation' onClick={() => setClosed(true)}>✕</button>
        </div>
        <dialog ref={info} className='m-auto max-w-md rounded-xl bg-ui-panel p-5 text-ui-text backdrop:bg-black/60'>
            <p>Hanasand AI processes the message text to translate it. This does not create a conversation in your chat history.</p>
            <button className={toolbarButton} onClick={() => info.current?.close()}>Close</button>
        </dialog>
        {error && <p role='alert'>{error}</p>}
        {text && <article className='whitespace-pre-wrap rounded-lg border border-ui-border p-4'>{text}</article>}
    </>
}

import { useEffect, useState } from 'react'
import { Monitor, Smartphone, Undo2, X } from 'lucide-react'
import WebsitePreview from './WebsitePreview'
import { nextFiles } from './nextFiles'
import NextPreview from './NextPreview'

export type Revision = { id: string, source: string }
type Props = {
    phone: boolean, setPhone: (value: boolean) => void,
    versions: Revision[], current: Revision, select: (version: Revision) => void,
    save: (version: Revision) => void, close: () => void, ask: (prompt: string) => void, chat: () => void,
}

const control = 'inline-flex min-h-9 items-center gap-2 rounded-lg px-3 hover:bg-ui-raised aria-pressed:bg-ui-raised'
export default function PreviewStudio({ phone, setPhone, versions, current, select, save, close, ask, chat }: Props) {
    const [editing, edit] = useState(false)
    const [draft, setDraft] = useState(current.source)
    const [preview, setPreview] = useState(current.source)
    useEffect(() => {
        const timer = setTimeout(() => setPreview(draft), 350)
        return () => clearTimeout(timer)
    }, [draft])
    const files = nextFiles(preview)
    const page = files.find(file => /^app\/page\.[jt]sx?$/.test(file.path))
    const local = page && !files.some(file => file.path.startsWith('app/api/')) && !/fetch\s*\(|['"]use server['"]/.test(page.content)
    const dirty = draft !== current.source
    const [before, , after] = current.source.match(/^([\s\S]*?^```[^\n]*\n)([\s\S]*?)(^```[\s\S]*)$/m)?.slice(1) || []
    const simple = !!before && !after.slice(3).includes('```')
    const value = simple ? draft.slice(before.length, -after.length - 1) : draft
    function commit() {
        if (!nextFiles(draft).length) return
        save({ id: crypto.randomUUID(), source: draft })
    }
    return <aside className='flex h-full min-h-0 min-w-0 flex-col bg-ui-panel text-sm text-ui-text'>
        <header className='flex flex-wrap items-center gap-1 border-b border-ui-border p-2'>
            <button type='button' className={control + ' md:hidden'} onClick={chat}>Chat</button>
            <select aria-label='Version history' className='max-w-32 rounded-lg bg-ui-panel p-2' disabled={dirty}
                value={current.id} onChange={e => select(versions.find(v => v.id === e.target.value) || current)}>
                {versions.map((v, i) => <option key={v.id} value={v.id}>Version {i + 1}</option>)}
            </select>
            <button type='button' className={control} aria-pressed={editing} onClick={() => edit(!editing)}>Edit code</button>
            <button type='button' aria-label='Desktop view' className={control + ' ml-auto'} aria-pressed={!phone}
                onClick={() => setPhone(false)}><Monitor size={16}/></button>
            <button type='button' aria-label='Mobile view' className={control} aria-pressed={phone}
                onClick={() => setPhone(true)}><Smartphone size={16}/></button>
            <button type='button' aria-label='Close workspace' className={control} onClick={() => {
                if (!dirty || window.confirm('Discard unsaved edits?')) close()
            }}><X size={17}/></button>
        </header>
        {editing && <div className='grid gap-2 p-3'>
            <textarea aria-label='Edit source' spellCheck={false} value={value} onChange={e => setDraft(
                simple ? before + e.target.value + '\n' + after : e.target.value
            )} className='h-[24dvh] w-full resize-y rounded-xl bg-ui-canvas p-3 font-mono text-xs leading-5'/>
            <div className='flex flex-wrap items-center gap-2'>
                <button type='button' className={control + ' bg-ui-text text-ui-canvas disabled:opacity-50'}
                    disabled={!dirty || !nextFiles(draft).length} onClick={commit}>Save version</button>
                <button type='button' disabled={!dirty} className={control} onClick={() => setDraft(current.source)}>
                    <Undo2 size={14}/>Undo edits</button>
                {dirty && !nextFiles(draft).length && <span role='alert'>Keep a complete page in a code block.</span>}
            </div>
        </div>}
        <div className='min-h-0 flex-1 overflow-auto p-3'>
            <div className={phone ? 'mx-auto max-w-[390px]' : 'w-full'}>
                {local && page && <WebsitePreview file={page.path} code={page.content}/>}
                {dirty ? <p className='py-3'>Save this version before starting a server.</p>
                    : <NextPreview source={current.source} id={current.id}/>}
            </div>
        </div>
        <footer className='flex flex-wrap items-center justify-between gap-2 border-t border-ui-border p-3'>
            <span className='text-xs text-ui-muted'>Versions stay in this workspace until you leave.</span>
            <button type='button' className={control} onClick={() => {
                ask('Revise this Next.js app. Return all updated files in fenced blocks with path comments.\n' + draft + '\nChange requested: ')
                chat()
            }}>Ask AI to edit ↗</button>
        </footer>
    </aside>
}

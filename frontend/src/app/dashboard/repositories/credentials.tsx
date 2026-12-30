'use client'

import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { attachGitHubCredential, removeGitHubCredential } from '@/components/ai/github'

type Entry = Pick<AIImportedRepo, 'id'|'fullName'|'branch'> & { saved: boolean }

export default function Credentials() {
    const [entries, setEntries] = useState<Entry[]>([])
    const [notice, setNotice] = useState('')
    const [busy, setBusy] = useState(false)
    async function load() {
        setBusy(true)
        setEntries([])
        setNotice('Loading repositories…')
        try {
            const response = await fetch('/api/ai/workspace', {cache:'no-store'})
            if (!response.ok) throw Error()
            const { workspace }: { workspace: AIWorkspaceBundle } = await response.json()
            if (workspace.authStatus !== 'ready') throw Error()
            const owned = workspace.repositories.filter(repo =>
                repo.accessScope === 'owned' && /^https:\/\/github\.com\//i.test(repo.sourceUrl))
            setEntries(owned.map(({id,fullName,branch,credential})=>({id,fullName,branch,saved:!!credential?.hasCredential})))
            setNotice(owned.length ? '' : 'No owned GitHub repositories.')
        } catch { setNotice('Could not load repository credentials. Reopen to retry.') }
        finally { setBusy(false) }
    }
    async function update(entry: Entry, form: HTMLFormElement, remove: boolean) {
        const token = String(new FormData(form).get('token') || '').trim()
        if (busy || (!remove && !token)) return
        if (remove && !confirm('Remove the saved token for '+entry.fullName+'? Private pulls and deployments may stop working.')) return
        form.reset()
        setBusy(true)
        setNotice('')
        try {
            if (remove) await removeGitHubCredential(entry.id)
            else if (!(await attachGitHubCredential(entry.id,token))?.hasCredential) throw Error()
            setEntries(current=>current.map(item=>item.id===entry.id ? {...item, saved:!remove} : item))
            setNotice((remove ? 'Removed token for ' : 'Saved token for ')+entry.fullName)
        } catch { setNotice('Could not verify the change. Reopen to check the saved status.') }
        finally { setBusy(false) }
    }
    return <details id='credentials' data-private className='text-sm'
        onToggle={event=>{if (event.currentTarget.open && !busy) void load(); else if (!event.currentTarget.open) setEntries([])}}>
        <summary className='flex cursor-pointer items-center gap-2 py-2 text-ui-muted'>
            <KeyRound size={16}/>GitHub credentials
        </summary>
        {entries.map(entry=><form key={entry.id} onSubmit={event=>{
            event.preventDefault()
            void update(entry,event.currentTarget,false)
        }} className='flex flex-wrap items-center gap-3 border-t border-ui-border py-3'>
            <span className='min-w-0 grow wrap-anywhere'>{entry.fullName} · {entry.branch}</span>
            <input required type='password' name='token' disabled={busy} placeholder={entry.saved ? 'Replace token' : 'New token'}
                aria-label={'GitHub token for '+entry.fullName} className='min-w-0 rounded-lg bg-ui-panel p-2' autoComplete='off'/>
            <button className='rounded-lg bg-ui-raised px-3 py-2' disabled={busy}>{entry.saved ? 'Replace' : 'Save'}</button>
            {entry.saved && <button type='button' className='text-ui-muted' disabled={busy} onClick={e=>{
                if (e.currentTarget.form) void update(entry,e.currentTarget.form,true)
            }}>Remove</button>}
        </form>)}
        <p role='status' className='text-xs text-ui-muted'>{notice}</p>
    </details>
}

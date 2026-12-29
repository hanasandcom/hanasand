'use client'

import { useState } from 'react'
import { Sparkles, ArrowRight } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { openHomeChat } from '@/components/header/homeChat'
import { createAutomation, type AutomationPayload } from '@/utils/automations/client'
import { AutomationForm } from '../automationForm'
import { validateAutomationDraft } from '../automationDraft'
import { parseDraft, promptForDraft } from './draft'

export default function Builder() {
    const router = useRouter()
    const [text,setText] = useState('')
    const [id,setId] = useState('')
    const [draft,setDraft] = useState<AutomationPayload | null>(null)
    const [busy,setBusy] = useState('')
    const [message,setMessage] = useState('')
    function generate() {
        const key = crypto.randomUUID()
        setId(key)
        setMessage('')
        openHomeChat(promptForDraft(text.trim(),key))
    }
    async function load() {
        setBusy('load')
        try {
            const response = await fetch('/api/ai/workspace?view=draft&id='+id,{cache:'no-store'})
            if (!response.ok) throw Error()
            const {content} = await response.json()
            const result = parseDraft(content,id)
            if (!result) {
                setMessage('No matching draft yet. Send the request in chat, wait for the reply, then try again.')
                return
            }
            setMessage('')
            setDraft(result)
        } catch {setMessage('Could not load the AI draft. Try again.')}
        finally {setBusy('')}
    }
    async function save() {
        if (!draft || busy) return
        const problem = validateAutomationDraft(draft)
        if (problem) return setMessage(problem.message)
        setBusy('save')
        try {
            const {automation} = await createAutomation(draft)
            setDraft(null)
            setId('')
            setText('')
            router.push('/automation/health?monitor='+encodeURIComponent(automation.id))
        } catch (e) {setMessage(e instanceof Error?e.message:'Could not save the automation.')}
        finally {setBusy('')}
    }
    if (draft) return <div className='mb-8'>
        <p className='mb-4 text-sm text-ui-muted'>Review the draft and add destinations. Switch on Automation active to start it.</p>
        <AutomationForm draft={draft} selected={null} busy={busy} message={message} canManageSystem={false}
            onChange={setDraft} onSave={save} onCancel={()=>{setDraft(null);setId('');setMessage('')}}/>
    </div>
    return <section className='mb-7 text-sm'>
        <form onSubmit={event=>{event.preventDefault();generate()}}
            className='flex items-center gap-3 rounded-xl border border-ui-border bg-ui-panel p-2 pl-4'>
            <Sparkles size={17}/>
            <input className='min-w-0 flex-1 outline-none' value={text} maxLength={600} aria-label='Describe an automation'
                placeholder='Check my store every five minutes' onChange={e=>{setText(e.target.value);setId('');setMessage('')}}/>
            <button aria-label='Draft with AI' title='Draft with AI' disabled={!text.trim()} className='rounded-lg bg-ui-raised p-2'>
                <ArrowRight size={16}/></button>
        </form>
        {id && <button className='mt-3 rounded-lg bg-ui-panel px-3 py-2' disabled={!!busy} onClick={load}>
            {busy?'Loading…':'Review AI reply'}</button>}
        <p role='status' className='mt-2 text-xs text-ui-muted'>{message}</p>
    </section>
}

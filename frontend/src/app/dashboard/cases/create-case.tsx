'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { exposureDraft } from '@/components/ti/exposure'
import { investigationTerm } from '@/components/ti/investigation'
import { sandboxEvidence } from './sandboxEvidence'
import { createCaseFromAlert } from './alertCaseHandoff'
import type { CaseRow } from './caseTypes'
import { Plus } from 'lucide-react'

const control = 'w-full rounded-lg border border-ui-border bg-ui-canvas px-3 py-2 text-sm text-ui-text disabled:opacity-50'
export function CreateCase({ organizationId, draft, cases = [], tenantId, alertId }: { cases?: CaseRow[], tenantId?: string, organizationId?: string, alertId?: string, draft?: { title: string, summary: string } }) {
    const headingId = useId()
    const router = useRouter()
    const search = useSearchParams()
    const evidence = draft ? undefined : sandboxEvidence(search) ?? exposureDraft(search)
    const sourceAlertId = alertId || search?.get('alert') || undefined
    const subject = evidence?.subject || investigationTerm(search?.get('investigate'))
    const autoOpenedDraft = useRef('')
    const [destination,setDestination] = useState('')
    const targets = evidence ? cases.filter(row => row.canManage !== false && (row.caseId || row.id)) : []
    const dialog = useRef<HTMLDialogElement>(null)
    const requestId = useRef('')
    const [title, setTitle] = useState('')
    const [summary, setSummary] = useState('')
    const [priority, setPriority] = useState('medium')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    function open() {
        requestId.current = crypto.randomUUID()
        setDestination('')
        setTitle((draft?.title ?? (subject ? `Investigate ${subject}` : '')).slice(0, 200))
        setSummary((draft?.summary ?? evidence?.summary ?? (subject ? `Review related findings for ${subject}.` : '')).slice(0, 5000))
        setPriority('medium'); setError('')
        dialog.current?.showModal()
    }
    useEffect(() => {
        const draftKey = JSON.stringify([subject, evidence?.summary])
        if (search?.get('draft') !== 'case' || !subject || autoOpenedDraft.current === draftKey) return
        autoOpenedDraft.current = draftKey
        open()
    }, [search, subject])
    async function create(event: React.FormEvent) {
        event.preventDefault()
        if (busy) return
        setBusy(true); setError('')
        try {
            const params = new URLSearchParams(organizationId ? { organizationId } : {})
            if (destination) {
                if (!targets.some(row => (row.caseId || row.id) === destination)) throw new Error('Select an available case.')
                const body = /^HA-[1-9]\d*$/.test(destination) ? { comment: summary.trim() } : {
                    action: 'note', tenantId, organizationId, note: summary.trim(), idempotencyKey: requestId.current,
                }
                const path = encodeURIComponent(destination) + '?' + params
                const saved = await fetch('/api/cases/' + path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
                if (!saved.ok) throw new Error('Could not attach evidence. Check case permissions.')
                dialog.current?.close()
                router.push('/cases/' + path)
                return
            }
            const caseId = sourceAlertId
                ? await createCaseFromAlert(sourceAlertId, { tenantId, organizationId, note: summary.trim(), idempotencyKey: requestId.current })
                : await createManualCase(title.trim(), summary.trim(), priority, requestId.current, params)
            dialog.current?.close()
            if (sourceAlertId) params.set('alertId', sourceAlertId)
            router.push(`/cases/${encodeURIComponent(caseId)}${params.size ? `?${params}` : ''}`)
        } catch (error) { setError(error instanceof Error ? error.message : 'Could not create the case. Please retry.') }
        finally { setBusy(false) }
    }
    return <>
        <button type='button' onClick={open} className='inline-flex h-8 items-center justify-center gap-1.5 rounded px-2 text-sm font-medium text-ui-text transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary'><Plus aria-hidden='true' className='h-4 w-4' />{evidence ? 'Add to case' : draft ? 'Draft case' : subject ? `Draft case for ${subject}` : 'Create case'}</button>
        <dialog ref={dialog} aria-labelledby={headingId} onCancel={event => { if (busy) event.preventDefault() }} className='m-auto w-[90vw] max-w-lg rounded-lg border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-ui-backdrop'>
            <form onSubmit={create} className='grid gap-4'>
                <h2 id={headingId} className='text-lg font-semibold'>{evidence ? 'Add to case' : 'Create case'}</h2>
                {!!targets.length && <label className='grid gap-1 text-sm'>Case<select className={control} disabled={busy} value={destination} onChange={e=>setDestination(e.target.value)}>
                    <option value=''>New case</option>
                    {targets.map(row=><option key={row.caseId||row.id} value={row.caseId||row.id}>{row.title}</option>)}
                </select></label>}
                {!destination && <p className='text-sm text-ui-muted'>{organizationId ? 'Create a case in the selected organization.' : 'Create a case in your personal workspace.'}</p>}
                {!destination && <label className='grid gap-1 text-sm'>Title<input autoFocus required maxLength={200} className={control} value={title} disabled={busy} onChange={event => setTitle(event.target.value)} /></label>}
                <label className='grid gap-1 text-sm'>Description<textarea maxLength={5000} required={!!destination} rows={4} className={control} value={summary} disabled={busy} onChange={event => setSummary(event.target.value)} /></label>
                {!destination && <label className='grid gap-1 text-sm'>Severity<select aria-label='Severity' className={control} value={priority} disabled={busy} onChange={event => setPriority(event.target.value)}><option value='low'>Low</option><option value='medium'>Medium</option><option value='high'>High</option><option value='critical'>Critical</option></select></label>}
                {error && <p role='alert' className='text-sm text-ui-text'>{error}</p>}
                <div className='flex justify-end gap-2'><button type='button' className='rounded-lg border border-ui-border px-3 py-2 text-sm' disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button><button type='submit' disabled={busy || !(destination ? summary : title).trim()} className='rounded-lg bg-ui-primary px-3 py-2 text-sm font-medium text-ui-on-primary disabled:opacity-50'>{busy ? 'Saving…' : destination ? 'Add note' : 'Create case'}</button></div>
            </form>
        </dialog>
    </>
}

async function createManualCase(title: string, summary: string, priority: string, idempotencyKey: string, params: URLSearchParams) {
    const response = await fetch(`/api/cases?${params}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sourceType: 'manual', title, summary, priority, idempotencyKey }) })
    const payload = await response.json()
    if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : payload.error?.message || 'Could not create the case. Please retry.')
    if (typeof payload.case?.id !== 'string' || !payload.case.id) throw new Error('The server did not return a case. Please retry.')
    return payload.case.id as string
}

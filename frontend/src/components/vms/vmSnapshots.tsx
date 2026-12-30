import VmBackupSettings from './vmBackupSettings'
import { useCallback, useEffect, useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { canCopyDisk } from './vmHistory'

type Row = { id: string, safety: boolean, createdAt: string }
type Review = { action: 'restore' | 'delete', row: Row }
type History = {
    scope: string
    stopped: boolean
    rows: Row[]
    last?: { action: string, started: boolean, failed: boolean, time: string }
}
const button = 'min-h-10 font-semibold text-ui-primary hover:underline disabled:opacity-50'
const label = (row: Row) => new Date(row.createdAt).toLocaleString() + ' · ' + row.id.slice(-6)

export default function VmSnapshots({ vm }: { vm: VM }) {
    const workspace = useWorkspace()
    const [open, setOpen] = useState(false)
    if (!canCopyDisk(vm, workspace)) return null
    return <section className='rounded-lg border border-ui-border bg-ui-panel p-4 text-sm text-ui-text'>
        <button type='button' className='min-h-10 text-base font-medium' aria-expanded={open} onClick={() => setOpen(!open)}>
            Disk snapshots, backups and sizing {open ? '−' : '+'}
        </button>
        {open && <Panel key={JSON.stringify([vm.name, vm.organization_id])} vm={vm} />}
    </section>
}

function Panel({ vm }: { vm: VM }) {
    const [history, setHistory] = useState<History>()
    const [review, setReview] = useState<Review>()
    const [confirmation, setConfirmation] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const path = '/vm/' + encodeURIComponent(vm.name) + '/snapshots'
    const org = vm.organization_id
    const request = useCallback(async (body?: string) => {
        setBusy(true)
        setError('')
        const headers = new Headers()
        if (org) headers.set('x-organization-id', org)
        try {
            if (body) {
                headers.set('Content-Type', 'application/json')
                await backendJsonRequest(path, { headers, method: 'POST', body, errorMessage: 'Snapshot request failed.' })
            }
            setHistory(await backendJsonRequest<History>(path, { headers, cache: 'no-store', errorMessage: 'Unable to load snapshots.' }))
        } catch (err) {
            setHistory(undefined)
            setError(err instanceof Error ? err.message : 'Refresh before retrying.')
        } finally { setBusy(false) }
    }, [org, path])
    useEffect(() => { void request() }, [request])
    const last = history?.last
    const pending = last?.started && Date.now() - Date.parse(last.time) < 3600000
    useEffect(() => {
        if (!pending || busy) return
        const timer = setTimeout(() => void request(), 5000)
        return () => clearTimeout(timer)
    }, [pending, busy, request])
    const used = history?.rows.filter(row => !row.id.includes('-daily-')).length ?? 0
    const disabled = busy || pending || !history?.stopped
    function submit() {
        void request(JSON.stringify({
            scope: history?.scope, action: review?.action || 'create', snapshot: review?.row.id,
            confirmation: review ? confirmation : undefined,
        }))
        setReview(undefined)
        setConfirmation('')
    }
    return <>
        <p className='my-2 max-w-2xl leading-6 text-ui-muted'>
            Snapshots use space on this host and include credentials. Keep a separate backup.
            Shut down fully before creating, restoring or deleting snapshots. Refresh after shutdown.
        </p>
        <button type='button' className={button} disabled={busy || !!review} onClick={() => void request()}>
            {busy ? 'Checking…' : 'Refresh'}
        </button>
        {error && <p role='alert'>{error}</p>}
        {last && <p role='status'>Last {last.action} · {new Date(last.time).toLocaleString()} · {last.started
            ? pending ? 'In progress' : 'Completion unknown. Check the VM before retrying.'
            : last.failed ? 'Could not confirm completion. Check VM settings and snapshot history.' : 'Completed'}</p>}
        {history && <>
            <VmBackupSettings vm={vm} />
            <p>{used} of 6 manual and safety slots used. One slot is reserved for recovery.</p>
            <button type='button' className={button} disabled={disabled || !!review || used >= 5}
                onClick={submit}>Create snapshot</button>
            {history.rows.map(row => <div key={row.id} className='border-t border-ui-border py-2'>
                <p>{row.safety ? 'Before restore' : row.id.includes('-daily-') ? 'Daily' : 'Manual'} · {label(row)}</p>
                {review?.row.id === row.id ? <div>
                    <p>{review.action === 'delete' ? 'Permanently delete this snapshot?' :
                        'Replace the entire disk, including credentials? A recovery snapshot is saved first. VM settings must match.'}</p>
                    <label>Type {vm.name} to confirm
                        <input className='m-2 rounded border border-ui-border bg-ui-panel p-2' value={confirmation}
                            autoComplete='off' onChange={e => setConfirmation(e.target.value)} />
                    </label>
                    <button type='button' className={button} disabled={disabled || confirmation !== vm.name}
                        onClick={submit}>Confirm {review.action}</button>
                    <button type='button' className='ml-4 min-h-10' onClick={() => {
                        setReview(undefined)
                        setConfirmation('')
                    }}>Cancel</button>
                </div> : <div className='flex gap-4'>
                    <button type='button' className={button} disabled={disabled || !!review || used >= 6}
                        onClick={() => setReview({ action: 'restore', row })}>Restore</button>
                    <button type='button' className={button} disabled={disabled || !!review}
                        onClick={() => setReview({ action: 'delete', row })}>Delete</button>
                </div>}
            </div>)}
        </>}
    </>
}

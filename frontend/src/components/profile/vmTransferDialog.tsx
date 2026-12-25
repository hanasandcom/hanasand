import { useEffect, useRef, useState } from 'react'
import { Copy, Disc3 } from 'lucide-react'
import fetchWithRetry from '@/utils/fetchWithRetry'
import { vmActionStyle } from '../vms/actionStyle'
import VmOperatingSystemPicker from './vmOperatingSystemPicker'
import VmCustomResourceFields from './vmCustomResourceFields'

export type TransferMode = 'duplicate' | 'switch'

export function TransferActions({ vm, choose }: { vm: VM, choose: (mode: TransferMode) => void }) {
    const style = `${vmActionStyle} justify-start px-3 text-ui-text`
    return <>
        {vm.can_delete && <button type='button' onClick={() => choose('switch')} className={style}>
            <Disc3 className='size-4' /> Switch OS
        </button>}
        <button type='button' onClick={() => choose('duplicate')} className={style}><Copy className='size-4' /> Duplicate</button>
    </>
}

export default function VmTransferDialog({ vm, mode, close, queued }: {
    vm: VM, mode: TransferMode, close: () => void, queued: (message: string) => void
}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const switching = mode === 'switch'
    const [keepOriginal, setKeepOriginal] = useState(!vm.can_delete)
    const retire = switching && !keepOriginal
    const label = switching ? 'Switch OS' : 'Duplicate'
    const prefix = vm.name.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 58)
    const [name, setName] = useState(prefix + (switching ? '-new' : '-copy'))
    const [os, setOs] = useState('')
    const [cpu, setCpu] = useState(String(vm.limits_cpu || 1))
    const [memory, setMemory] = useState(String(parseInt(String(vm.limits_memory), 10) || 2))
    const [disk, setDisk] = useState('40')
    const [confirmation, setConfirmation] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const running = vm.status?.toLowerCase() === 'running'
    const ready = switching ? running && Boolean(os) && (!retire || confirmation === vm.name)
        : running || vm.status?.toLowerCase() === 'stopped'
    const desktop = os === 'ubuntu-24.04-desktop'
    const field = 'rounded-lg border border-ui-border bg-ui-canvas px-3 py-2 text-ui-text'
    useEffect(() => {
        const element = dialog.current
        element?.showModal()
        return () => element?.close()
    }, [])

    async function submit() {
        if (busy || !ready) return
        setBusy(true)
        setError('')
        try {
            const response = await fetchWithRetry('/api/backend/vm/' + encodeURIComponent(vm.name) + '/transfer', {
                method: 'POST', retries: 0,
                headers: { 'Content-Type': 'application/json', ...(vm.organization_id ? { 'x-organization-id': vm.organization_id } : {}) },
                body: JSON.stringify(!switching ? { name, mode } : {
                    name, os, mode: retire ? 'switch' : 'migrate', confirmation: retire ? confirmation : undefined,
                    resources: { cpu, memory: memory + 'GiB', disk: disk + 'GiB' } }),
            })
            const result = await response.json()
            if (!response.ok) return setError(result.error || 'Unable to start transfer.')
            queued(`Copying to ${name}. Check its status in Virtual machines.`)
            close()
        } catch {
            setError('Could not confirm the transfer. Check your VM list before retrying.')
        } finally { setBusy(false) }
    }

    return <dialog ref={dialog} aria-label={label} onCancel={event => { event.preventDefault(); if (!busy) close() }}
        className='m-auto w-11/12 max-w-lg rounded-2xl border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-ui-backdrop'>
        <form className='grid gap-4 text-sm' onSubmit={event => { event.preventDefault(); void submit() }}>
            <h2 className='text-lg font-semibold'>{label} · {vm.display_name || vm.name}</h2>
            <p className='text-ui-muted'>Current OS · {vm.config_image_os} {vm.config_image_version}</p>
            {switching ? <p>Copies and verifies /home on a fresh VM, including across filesystems. System packages and files outside /home
                stay on the original. Pause writes before continuing.</p> : <p>
                    Copies the entire system disk, including packages, services, settings and files.
                    The copy stays stopped. Review copied credentials and network settings before starting it.
            </p>}
            {!switching && running && <p className='text-ui-muted'>For a consistent database backup, stop writes before copying.</p>}
            {switching && !running && <p role='alert' className='text-ui-warning'>Start the source VM before copying files.</p>}
            <label className='grid gap-1 text-ui-muted'>New VM name
                <input className={field} required pattern='[a-z][a-z0-9\-]{0,61}[a-z0-9]' value={name} disabled={busy}
                    onChange={event => setName(event.target.value)} /></label>
            {switching && <>
                <VmOperatingSystemPicker value={os} onChange={setOs} disabled={busy} />
                <VmCustomResourceFields cpu={cpu} memory={memory} disk={disk} minimumMemory={desktop ? 8 : 1}
                    minimumDisk={desktop ? 40 : os === 'kali' ? 30 : 20} disabled={busy}
                    onCpuChange={setCpu} onMemoryChange={setMemory} onDiskChange={setDisk} />
                <label className='flex items-center gap-2'>
                    <input type='checkbox' checked={keepOriginal} disabled={busy || !vm.can_delete}
                        onChange={event => setKeepOriginal(event.target.checked)} /> Keep original VM
                </label>
            </>}
            {retire ? <label className='grid gap-2'>
                After verification, the original will stop and be scheduled for deletion. You can restore it for 14 days.
                <span>Type <strong>{vm.name}</strong> to confirm</span>
                <input className={field} required autoComplete='off' value={confirmation} disabled={busy}
                    onChange={event => setConfirmation(event.target.value)} />
            </label> : <p className='text-ui-muted'>The original VM stays unchanged.</p>}
            {error && <p role='alert' className='text-ui-danger'>{error}</p>}
            <div className='flex justify-end gap-2'>
                <button type='button' className={`${vmActionStyle} px-3`} disabled={busy} onClick={close}>Cancel</button>
                <button className={`${vmActionStyle} bg-ui-raised px-4`}
                    disabled={busy || !ready}>{busy ? 'Starting…' : label}</button>
            </div>
        </form>
    </dialog>
}

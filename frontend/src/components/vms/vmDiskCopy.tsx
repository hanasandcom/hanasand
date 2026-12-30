import { useState } from 'react'
import Link from 'next/link'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import VmTransferDialog from '@/components/profile/vmTransferDialog'
import { canCopyDisk } from './vmHistory'

export default function VmDiskCopy({ vm }: { vm: VM }) {
    const workspace = useWorkspace()
    const [open, setOpen] = useState(false)
    const [notice, setNotice] = useState('')
    if (!canCopyDisk(vm, workspace)) return null
    return <section className='rounded-lg border border-ui-border bg-ui-panel p-4 text-sm text-ui-text'>
        <h2 className='text-base font-medium'>Disk copy</h2>
        <p className='my-2 max-w-2xl leading-6 text-ui-muted'>
            Create a stopped VM from a snapshot of this disk. The copy includes credentials and uses additional storage.
            Pause writes first. Review copied credentials and network settings before starting it.
        </p>
        {notice ? <p role='status'>{notice} <Link href='/vms' className='underline'>Open inventory</Link></p>
            : <button type='button' className='min-h-10 font-semibold text-ui-primary hover:underline'
                onClick={() => setOpen(true)}>Review disk copy</button>}
        {open && <VmTransferDialog vm={vm} mode='duplicate' close={() => setOpen(false)} queued={setNotice} />}
    </section>
}

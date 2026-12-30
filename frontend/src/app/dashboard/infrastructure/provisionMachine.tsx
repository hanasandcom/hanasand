import { useRef, useState } from 'react'
import Link from 'next/link'
import { VmNameField } from '@/components/profile/vmCreateFields'
import { getVmResourceAllocation, getVmResourceError } from '@/utils/vms/resourceAllocation'
import postVM from '@/utils/vms/fetch/postVM'

type Size = { cpu: string, memory: string, disk: string }
const fields = [['cpu', 'vCPU'], ['memory', 'Memory (GiB)'], ['disk', 'Disk (GiB)']] as const

export default function ProvisionMachine({ suggested, organizationId, workspace }: {
    suggested: Size, organizationId: string, workspace: string,
}) {
    const [size, setSize] = useState(suggested)
    const [name, setName] = useState('')
    const [review, setReview] = useState(false)
    const [busy, setBusy] = useState(false)
    const [created, setCreated] = useState('')
    const [error, setError] = useState('')
    const field = useRef<HTMLInputElement>(null)
    const submitting = useRef(false)
    const invalid = getVmResourceError('custom', size.cpu, size.memory, size.disk, 1, 20)

    async function create() {
        if (invalid || !review || submitting.current) return
        submitting.current = true
        setBusy(true)
        setError('')
        try {
            const result = await postVM({
                name, os: 'ubuntu-24.04', organization_id: organizationId || null,
                resources: getVmResourceAllocation('custom', size.cpu, size.memory, size.disk),
            })
            if (result.status === 201) setCreated(result.vm?.name || name)
            else {
                setError(result.message)
                setReview(false)
            }
        } finally {
            submitting.current = false
            setBusy(false)
        }
    }

    if (created) return <p role='status'>Queued {created}. <Link className='underline' href={'/vms/' + encodeURIComponent(created)}>
        Follow setup</Link></p>
    return <details>
        <summary className='cursor-pointer py-2 font-semibold text-ui-primary'>Provision a new VM</summary>
        <p className='mb-3'>Creates a clean Ubuntu 24.04 LTS machine in {workspace}. The original stays unchanged.
            Applications, data and network routes are not copied. The new machine uses additional capacity.</p>
        {review ? <div className='grid gap-3'>
            <p>Review {name} · {size.cpu} vCPU · {size.memory} GiB memory · {size.disk} GiB disk</p>
            <div className='flex flex-wrap gap-3'>
                <button type='button' className='rounded-lg bg-ui-text px-3 py-2 text-ui-canvas' disabled={busy} onClick={create}>
                    {busy ? 'Creating…' : 'Confirm and create VM'}
                </button>
                <button type='button' disabled={busy} onClick={() => setReview(false)}>Edit</button>
            </div>
        </div> : <form className='grid gap-3' onSubmit={event => {
            event.preventDefault()
            if (!invalid) setReview(true)
        }}>
            <VmNameField nameInput={field} name={name} setName={setName} creating={busy} />
            <div className='grid gap-3 sm:grid-cols-3'>
                {fields.map(([key, label]) => <label key={key} className='grid min-w-0 gap-1'>{label}
                    <input type='number' required value={size[key]} className='min-w-0 rounded-lg bg-ui-raised p-2'
                        onChange={e => setSize({ ...size, [key]: e.target.value })} />
                </label>)}
            </div>
            {invalid && <p role='alert'>{invalid}</p>}
            <button type='submit' disabled={!!invalid} className='w-fit rounded-lg bg-ui-raised px-3 py-2'>Review VM</button>
        </form>}
        {error && <p role='alert' className='mt-2 text-ui-danger'>{error}</p>}
    </details>
}

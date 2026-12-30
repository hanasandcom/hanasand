import Link from 'next/link'
import type { VmCreateProps } from './vmCreateFields'

type Props = Pick<VmCreateProps, 'canCreate' | 'permissionMessage'> & {
    unresolvedSetupPrompt: boolean
    creating: boolean
    creationError: string
}

export default function VmCreateFooter({canCreate, permissionMessage, unresolvedSetupPrompt, creating, creationError}: Props) {
    return <>
        {!canCreate && permissionMessage && <p role='status' className='rounded-lg border border-ui-border bg-ui-panel px-3 py-2.5 text-sm leading-5 text-ui-muted'>{permissionMessage}</p>}
        {unresolvedSetupPrompt && <p className='text-xs text-ui-muted'>Press Enter to create the VM from your description.</p>}
        <button disabled={creating || Boolean(permissionMessage) || unresolvedSetupPrompt}
            aria-disabled={!canCreate || undefined}
            className={'h-10 w-fit justify-self-end rounded-lg bg-ui-primary px-5 text-sm font-semibold text-ui-on-primary '
                + 'disabled:opacity-50 '
                + (!canCreate ? 'cursor-not-allowed opacity-50' : '')}>
            Create VM</button>
        {creationError === 'VM and container limit reached.' ? <div role='alert' className='text-sm'>
            <p>All instance slots are in use. Stopped instances still count.</p>
            <div className='mt-2 flex gap-4'>
                <Link href='/vms' className='underline'>Manage instances</Link>
                <Link href='/pricing?upgrade=compute' target='_blank' rel='noopener noreferrer' className='underline'>
                    Review extra capacity ↗</Link>
            </div>
        </div> : creationError && <p role='alert' className='rounded-lg border border-ui-danger/25 bg-ui-danger/5 p-3 text-sm text-ui-danger'>
            {creationError}</p>}
    </>
}

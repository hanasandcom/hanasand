import { ChevronDown, TriangleAlert } from 'lucide-react'
import { vmActionStyle } from '../vms/actionStyle'

type Props = {
    canRestore: boolean
    instanceMissing: boolean
    busy: boolean
    expired: boolean
    error: boolean
    display: string
    showDeletion: boolean
    action: string
    toggle: () => void
    restore: () => void
}

export default function DeletionActions({
    canRestore, instanceMissing, busy, expired, error, display, showDeletion, action, toggle, restore,
}: Props) {
    return <div className='ml-auto flex shrink-0 items-center justify-end gap-1 @2xl:w-40 @max-sm:flex-col'>
        {canRestore && <button type='button' disabled={busy || expired} onClick={restore}
            className={`${vmActionStyle} bg-ui-panel px-2 text-xs text-ui-muted hover:text-ui-text`}>
            {busy ? 'Restoring…' : 'Restore VM'}
        </button>}
        <button type='button' className={action} aria-expanded={showDeletion}
            aria-label={`Deletion details for ${display}`} onClick={toggle}
            title={instanceMissing ? 'Disk cannot be restored' : error ? 'Host operation failed' : 'Deletion details'}>
            {error || instanceMissing ? <TriangleAlert className='size-4 text-ui-warning' />
                : <ChevronDown className={`size-4 ${showDeletion ? 'rotate-180' : ''}`} />}
        </button>
    </div>
}

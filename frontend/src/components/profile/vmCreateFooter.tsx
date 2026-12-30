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
        {creationError && <p role='alert' className='rounded-lg border border-ui-danger/25 bg-ui-danger/5 px-3 py-2.5 text-sm leading-5 text-ui-danger'>{creationError}</p>}
    </>
}

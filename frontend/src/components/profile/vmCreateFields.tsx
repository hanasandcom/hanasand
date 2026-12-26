import type { NotifyVmAction } from '@/components/vms/vmActionFeedback'
export type VmCreateProps = {
    id: string
    visible: boolean
    organizationId: string | null
    canCreate: boolean
    permissionMessage: string
    notify: NotifyVmAction
    onCreating: (creating: boolean) => void
    onCreated: (vm: VM | undefined, name: string, skipped?: boolean) => void
}
export function VmNameField({ nameInput, name, setName, creating }: { nameInput: React.RefObject<HTMLInputElement | null>, name: string, setName: (value: string) => void, creating: boolean }) {
    return (
            <label className='grid min-w-0 gap-1 text-sm text-ui-muted'>VM name
                <input ref={nameInput} value={name} onChange={event => setName(event.target.value)}
                    required pattern='[a-z][a-z0-9-]{0,61}[a-z0-9]' minLength={2} maxLength={63}
                    title='2–63 lowercase letters, numbers or hyphens, starting with a letter' disabled={creating}
                    className='h-11 w-full min-w-0 rounded-xl border border-ui-border bg-ui-raised px-3 text-ui-text' />
            </label>
    )
}

import { useSandboxWorkspace } from './useSandboxWorkspace'
import TerminalSignal from './terminalSignal'
import { ChevronDown, RefreshCw, SquareTerminal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { OrganizationSwitcher, useWorkspace } from '@/components/organizations/workspaceProvider'
import { useVmConsoleSession } from '@/components/vms/useVmConsoleSession'

type Props = { name: string, onClose(): void, onStatus(status: string): void }

export default function SandboxTerminal(props: Props) {
    const { organizationId, pending } = useSandboxWorkspace(props.name)
    const [attempt, setAttempt] = useState(0)
    if (pending) return <div role='status' className='p-3 text-xs'>Connecting…</div>
    return <Session key={JSON.stringify([organizationId, props.name, attempt])} {...props}
        organizationId={organizationId} retry={() => setAttempt(value => value + 1)} />
}

function Session({ name, organizationId, retry, onStatus, onClose }: Props & { organizationId?: string, retry(): void }) {
    const { canSwitchOrganization } = useWorkspace()
    const { status, container } = useVmConsoleSession(name, undefined, true, organizationId)
    useEffect(() => { onStatus(status === 'Connected' ? 'Terminal ready' : status) }, [status, onStatus])
    return (
        <>
            <div className='mt-2 flex shrink-0 items-center gap-2 px-2 text-xs text-ui-muted'>
                <SquareTerminal className='size-4 shrink-0 text-ui-success' />
                <span className='font-mono text-ui-text'>{name}</span>
                <TerminalSignal connected={status === 'Connected'} status={status} />
                <div className='flex-1' />
                <button type='button' aria-label='Reconnect terminal' onClick={retry} className='p-2'><RefreshCw size={16} /></button>
                <button type='button' aria-label='Close terminal' onClick={onClose} className='p-2'><ChevronDown size={16} /></button>
            </div>
            {status === 'Container not found in this workspace.' && canSwitchOrganization && (
                <div className='flex flex-wrap items-center gap-2 px-3 py-2 text-xs text-ui-muted'>
                    Switch workspace <OrganizationSwitcher />
                </div>
            )}
            <div className='min-h-0 flex-1 overflow-hidden px-2 pb-2'>
                <div ref={container} data-testid='share-terminal-xterm' aria-label={name + ' terminal'}
                    onKeyDown={event => event.stopPropagation()}
                    onPointerDown={event => event.currentTarget.querySelector('textarea')?.focus()}
                    className='h-full w-full overflow-hidden' />
            </div>
        </>
    )
}

import { useEffect, useRef, useState } from 'react'
import { Pause, Play, RefreshCcw, Trash2, X } from 'lucide-react'
import manageVM, { type VMAction } from '@/utils/vms/fetch/manage/manage'
import deleteVM from '@/utils/vms/fetch/deleteVM'
import { vmActionStyle } from '../vms/actionStyle'

export type GroupAction = VMAction | 'delete'
const actions = {
    start: { label: 'Start', Icon: Play, color: 'text-ui-success' },
    stop: { label: 'Stop', Icon: Pause, color: 'text-ui-danger' },
    restart: { label: 'Restart', Icon: RefreshCcw, color: 'text-ui-warning' },
    delete: { label: 'Delete', Icon: Trash2, color: 'text-ui-danger' },
}

export function eligible(vm: VM, action: GroupAction) {
    if (!vm.name || vm.deleted_at || vm.delete_after) return false
    if (action === 'delete') return vm.can_delete === true
    if (vm.can_manage === false) return false
    const status = vm.status?.toLowerCase()
    return action === 'start' ? ['stopped', 'offline', 'shut off'].includes(status) : status === 'running'
}

type Props = {
    visible: VM[]
    selected: VM[]
    select: (names: string[]) => void
    finished: (action: GroupAction, names: string[]) => void
}
type Plan = { action: GroupAction, targets: VM[], skipped: VM[] }

function identify(vm: VM) {
    return vm.display_name && vm.display_name !== vm.name ? `${vm.display_name} (${vm.name})` : vm.name
}

export default function VmGroupActions({ visible, selected, select, finished }: Props) {
    const [plan, setPlan] = useState<Plan | null>(null)
    const [failures, setFailures] = useState<string[]>([])
    const selectable = visible.filter(vm => vm.name && (vm.can_manage !== false || vm.can_delete))
    return <>
        {selectable.length > 0 && <div className='flex flex-wrap items-center gap-1 text-xs text-ui-muted sm:gap-2'>
            <label className='flex cursor-pointer items-center gap-2 pl-3 py-1 sm:pr-3'>
                <input type='checkbox' className='size-4 accent-current' aria-label='Select all visible VMs'
                    checked={selected.length === selectable.length}
                    ref={input => { if (input) input.indeterminate = selected.length > 0 && selected.length < selectable.length }}
                    onChange={event => select(event.target.checked ? selectable.map(vm => vm.name) : [])} />
                {selected.length ? `${selected.length} selected` : 'Select all'}
            </label>
            {selected.length > 0 && <>
                {(Object.keys(actions) as GroupAction[]).map(action => {
                    const { label, Icon, color } = actions[action]
                    const targets = selected.filter(vm => eligible(vm, action))
                    if (action === 'delete' && !targets.length) return null
                    return <button key={action} aria-label={label} type='button' disabled={!targets.length}
                        title={`${label} ${targets.length} eligible VMs`} className={`${vmActionStyle} px-2 ${color}`}
                        onClick={() => setPlan({ action, targets, skipped: selected.filter(vm => !eligible(vm, action)) })}>
                        <Icon className='size-4' /><span className='hidden sm:inline'>{label}</span>
                    </button>
                })}
                <button type='button' aria-label='Clear selection' className={`${vmActionStyle} w-9`} onClick={() => select([])}>
                    <X className='size-4' />
                </button>
            </>}
        </div>}
        {failures.length > 0 && <div role='alert' className='rounded-xl bg-ui-danger/10 p-3 text-sm text-ui-danger'>
            <button className='float-right px-2' onClick={() => setFailures([])}>Dismiss</button>
            {failures.map(message => <p className='wrap-anywhere' key={message}>{message}</p>)}
        </div>}
        {plan && <ConfirmGroup plan={plan} visible={visible} close={() => setPlan(null)} done={(names, errors) => {
            setFailures(errors)
            finished(plan.action, names)
            setPlan(null)
        }} />}
    </>
}

function ConfirmGroup({ plan, visible, close, done }: {
    plan: Plan
    visible: VM[]
    close: () => void
    done: (succeeded: string[], errors: string[]) => void
}) {
    const { action, targets, skipped } = plan
    const { label, color } = actions[action]
    const dialog = useRef<HTMLDialogElement>(null)
    const [confirmation, setConfirmation] = useState('')
    const [progress, setProgress] = useState<number | null>(null)
    const busy = progress !== null
    const challenge = `DELETE ${targets.length}`
    const changed = targets.some(vm => !visible.some(item => item.name === vm.name && identify(item) === identify(vm)
        && eligible(item, action)))
    const disabled = busy || changed || (action === 'delete' && confirmation !== challenge)

    useEffect(() => {
        const element = dialog.current
        element?.showModal()
        return () => element?.close()
    }, [])

    async function execute() {
        if (disabled) return
        setProgress(0)
        const queue = [...targets]
        const succeeded: string[] = []
        const errors: string[] = []
        async function worker() {
            while (queue.length && dialog.current) {
                const vm = queue.shift()!
                try {
                    const result = action === 'delete' ? await deleteVM(vm.name, vm.name) : await manageVM(vm.name, action)
                    if ('ok' in result ? result.ok : result.status === 200) succeeded.push(vm.name)
                    else errors.push(`${identify(vm)} — ${result.message}`)
                } catch {
                    errors.push(`${identify(vm)} — Check the VM status before retrying.`)
                }
                setProgress(succeeded.length + errors.length)
            }
        }
        await Promise.all(Array.from({ length: Math.min(4, targets.length) }, worker))
        if (dialog.current) done(succeeded, errors)
    }

    return <dialog ref={dialog} aria-label={`${label} selected VMs`} onCancel={event => { event.preventDefault(); if (!busy) close() }}
        className='m-auto w-11/12 max-w-md rounded-2xl border border-ui-border bg-ui-panel p-5 text-ui-text backdrop:bg-ui-backdrop'>
        <form className='grid gap-3 text-sm' onSubmit={event => { event.preventDefault(); void execute() }}>
            <h2 className='text-lg font-semibold'>{label} {targets.length} {targets.length === 1 ? 'VM' : 'VMs'}?</h2>
            <div className='max-h-[36dvh] space-y-1 overflow-y-auto wrap-anywhere'>
                {targets.map(vm => <p key={vm.name}>{identify(vm)}</p>)}
                {skipped.length > 0 && <p className='text-ui-muted'>Skipped due to status or permissions
                    {' — '}{skipped.map(identify).join(', ')}
                </p>}
            </div>
            {action === 'delete' && <>
                <p>These VMs will stop and access will be blocked. After 14 days, the VMs and their disks will be permanently deleted.</p>
                <label>Type <strong>{challenge}</strong> to confirm
                    <input autoComplete='off' value={confirmation} disabled={busy} onChange={event => setConfirmation(event.target.value)}
                        className='mt-2 w-full rounded-lg border border-ui-border bg-ui-canvas px-3 py-2' />
                </label>
            </>}
            {!busy && changed && <p role='alert'>The inventory changed. Close this dialog and review your selection.</p>}
            <div className='flex justify-end gap-2'>
                <button type='button' disabled={busy} onClick={close} className={`${vmActionStyle} px-3`}>Cancel</button>
                <button type='submit' disabled={disabled} className={`${vmActionStyle} px-4 ${color}`}>
                    {busy ? `${progress} / ${targets.length}` : label}
                </button>
            </div>
        </form>
    </dialog>
}

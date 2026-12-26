'use client'

import AddToOrganization from '../vms/addToOrganization'
import Link from 'next/link'
import { useState } from 'react'
import DeleteVmDialog from '../vms/deleteVmDialog'
import restoreVM from '@/utils/vms/fetch/restoreVM'
import deleteVM from '@/utils/vms/fetch/deleteVM'
import VmTransferDialog, { TransferActions, type TransferMode } from './vmTransferDialog'
import VmRenameDialog from './vmRenameDialog'
import { ChevronDown, TriangleAlert, Cpu, MemoryStick, UserRound, Pencil, TerminalSquare, Trash2 } from 'lucide-react'
import formatUtcDateTime from '@/utils/date/formatUtcDateTime'
import formatDescription from '@/utils/vms/formatDescription'
import formatStatus from '@/utils/vms/formatStatus'
import { useRouter } from 'next/navigation'
import RestartButtons from '../vms/restartButtons'
import { vmActionStyle } from '../vms/actionStyle'
import VMSudoPassword from '../vms/vmSudoPassword'
import VMConnectLocally from '../vms/vmConnectLocally'
import type { NotifyVmAction } from '../vms/vmActionFeedback'
import FloatingActionMenu from '../vms/floatingActionMenu'

type VmRowProps = {
    vm: VM
    selected?: boolean
    canTransfer?: boolean
    toggle?: () => void
    renamed?: (value: string) => void
    update: () => void
    now: number
    onFeedback?: NotifyVmAction
    onPowerChanged?: (status: 'STOPPED' | 'RUNNING') => void
}

export default function VMRow({ vm, update, now, onFeedback, onPowerChanged, selected, toggle, renamed, canTransfer }: VmRowProps) {
    const router = useRouter()
    const [confirmingDelete, setConfirmingDelete] = useState(false)
    const [busy, setBusy] = useState(false)
    const [transfer, setTransfer] = useState<TransferMode>()
    const [renaming, setRenaming] = useState(false)
    const [showDeletion, setShowDeletion] = useState(false)
    const deleted = Boolean(vm.deleted_at || vm.delete_after)
    const expired = Boolean(vm.delete_after && new Date(vm.delete_after).getTime() <= now)
    const instanceMissing = vm.deletion_restore?.instanceMissing === true
    const deadline = expired ? 'Deletion pending' : formatUtcDateTime(vm.delete_after)
    const deletionLabel = expired ? 'Recovery period ended' : instanceMissing ? 'Cannot restore · Deletes after' : 'Restore before'
    const name = vm.name || 'Unnamed virtual machine'
    const ip = vm.instance_missing ? 'Missing on host' : vm.device_eth0_ipv4_address || 'IP pending'
    const status = deleted ? 'Scheduled for deletion' : formatStatus(vm.status) || 'Syncing'
    const os = [vm.config_image_os, vm.config_image_version].filter(Boolean).join(' ')
    const image = os || formatDescription(vm.config_image_description)
    const lastUsed = vm.last_used ? formatUtcDateTime(vm.last_used) : vm.last_checked ? `Checked ${formatUtcDateTime(vm.last_checked)}` : 'Telemetry pending'
    const dot = status === 'Running' ? 'bg-ui-success'
        : ['Stopped', 'Offline', 'Shut off'].includes(status) ? 'bg-ui-danger' : 'bg-ui-warning'
    const owner = vm.owner || vm.created_by
    const chip = 'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium tabular-nums'
    const icon = 'size-3 shrink-0'
    const action = `${vmActionStyle} w-9 border-transparent bg-ui-panel text-ui-muted hover:text-ui-text`
    const display = vm.display_name || name

    function openDetails() {
        if (!vm.name) {
            onFeedback?.('This virtual machine is missing its instance name.', 'error')
            return
        }
        router.push(`/vm/${vm.name}`)
    }

    async function handleDelete(confirmation: string) {
        if (!vm.name || busy) return
        setBusy(true)
        onFeedback?.(`Scheduling ${vm.name} for deletion…`, 'progress', `vm-${vm.name}-delete`)
        try {
            const result = await deleteVM(vm.name, confirmation)
            if (result.status === 200) {
                setConfirmingDelete(false)
                onFeedback?.(`${vm.name} is scheduled for deletion.`, 'success', `vm-${vm.name}-delete`)
            } else {
                onFeedback?.(result.message, 'error', `vm-${vm.name}-delete`)
            }
            update()
        } catch {
            const message = 'Unable to schedule this VM for deletion. Check its current status and try again.'
            onFeedback?.(message, 'error', `vm-${vm.name}-delete`)
        } finally { setBusy(false) }
    }

    async function handleRestore() {
        if (busy) return
        setBusy(true)
        onFeedback?.(`Restoring ${name}…`, 'progress', `vm-${name}-restore`)
        try {
            const result = await restoreVM(name)
            if (result.status >= 200 && result.status < 300) {
                onFeedback?.(`${name} was restored.`, 'success', `vm-${name}-restore`)
                update()
            } else onFeedback?.(result.message, 'error', `vm-${name}-restore`)
        } catch {
            onFeedback?.(`Unable to restore ${name}. Please try again.`, 'error', `vm-${name}-restore`)
        } finally { setBusy(false) }
    }

    return (
        <>
            <article className={`@container grid min-w-0 gap-2 rounded-2xl border px-3 py-2.5 transition-colors ${selected
                ? 'border-ui-primary/50 bg-ui-primary/5' : 'border-ui-border bg-ui-raised hover:border-ui-muted/60'}`}>
                <div className='flex min-w-0 items-center gap-2'>
                    {deleted && <span aria-hidden='true' className='hidden size-4 shrink-0 @4xl:block' />}
                    {!deleted && toggle && <input type='checkbox' aria-label={`Select ${display}`} checked={selected}
                        disabled={!vm.name || (vm.can_manage === false && !vm.can_delete)}
                        onChange={toggle} className='size-4 shrink-0 cursor-pointer accent-current disabled:opacity-40' />}
                    <div className='grid min-w-0 flex-1 gap-1'>
                        <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
                            <div className='flex min-w-0 max-w-full items-center gap-1.5'>
                                <span role='img' aria-label={status} title={[status, vm.status_reason].filter(Boolean).join(' · ')}
                                    className={`size-2 shrink-0 rounded-full ${dot}`} />
                                <h3 title={name} className='min-w-0 truncate text-sm font-semibold text-ui-text'>
                                    {deleted ? display : <button type='button' onClick={openDetails} data-vm-primary-action
                                        className='block max-w-full truncate hover:underline' title={`Open details for ${display}`}>
                                        {display}
                                    </button>}
                                </h3>
                                {vm.managed && <span className='text-xs font-medium text-ui-text/60'>Managed</span>}
                            </div>
                            <span className='inline-flex max-w-full flex-wrap gap-1'>
                                <span className={`${chip} border-ui-success/25 bg-ui-success/10 text-ui-success`}>
                                    <Cpu className={icon} />{vm.limits_cpu ? `${vm.limits_cpu} CPU` : 'CPU —'}
                                </span>
                                <span className={`${chip} border-ui-success/35 bg-ui-success/15 text-ui-success`} title='Memory'>
                                    <MemoryStick className={icon} />{vm.limits_memory || 'RAM —'}
                                </span>
                            </span>
                        </div>
                        <div className='flex min-w-0 items-center gap-1.5 text-xs text-ui-text/60'>
                            <span className='truncate'>{vm.organization_name || vm.primary_host || 'Personal'}</span>
                            <span className='h-3 border-l border-ui-border' />
                            <UserRound className={icon} /><span className='truncate'>{owner || 'Unknown owner'}</span>
                            <span className='hidden truncate @md:inline @2xl:hidden'>· {ip}</span>
                        </div>
                        {deleted && <div className='text-xs text-ui-muted @4xl:hidden'>{deletionLabel} {deadline}</div>}
                    </div>
                    <div className='hidden min-w-0 flex-[0_1_12rem] gap-1 text-xs text-ui-text/60 @2xl:grid'>
                        <span className='truncate font-mono text-ui-text/80'>{ip}</span>
                        <span className='truncate'>{image}</span>
                    </div>
                    <div className='hidden min-w-0 flex-[0_1_12rem] gap-1 text-xs text-ui-text/60 @4xl:grid'>
                        <span className='truncate text-ui-text/75'>{deleted ? deletionLabel : vm.status_reason || status}</span>
                        <span className='truncate' title={deleted ? status : 'Last used'}>{deleted ? deadline : lastUsed}</span>
                    </div>
                    {vm.instance_missing && vm.can_delete && <button type='button' onClick={() => setConfirmingDelete(true)}
                        className={`${vmActionStyle} px-3 text-ui-danger`} aria-label={`Delete ${display}`}>
                        <Trash2 className='size-4' />
                    </button>}
                    {deleted && <div className='ml-auto flex shrink-0 items-center justify-end gap-1 @2xl:w-40 @max-sm:flex-col'>
                        {vm.can_delete && !instanceMissing && <button type='button' disabled={busy || expired} onClick={() => void handleRestore()} className={`${vmActionStyle} bg-ui-panel px-2 text-xs text-ui-muted hover:text-ui-text`}>{busy ? 'Restoring…' : 'Restore VM'}</button>}
                        <button type='button' className={action} aria-expanded={showDeletion}
                            aria-label={`Deletion details for ${display}`} onClick={() => setShowDeletion(!showDeletion)}
                            title={instanceMissing ? 'Disk cannot be restored' : vm.deletion_error ? 'Host operation failed' : 'Deletion details'}>
                            {vm.deletion_error || instanceMissing ? <TriangleAlert className='size-4 text-ui-warning' />
                                : <ChevronDown className={`size-4 ${showDeletion ? 'rotate-180' : ''}`} />}
                        </button>
                    </div>}
                    {!deleted && !vm.instance_missing && <div className='ml-auto flex items-center justify-end gap-1 @2xl:w-40
                        @max-[290px]:w-[72px] @max-[290px]:flex-wrap
                        @max-md:[&_button]:size-8 @max-md:[&_a]:size-8'>
                        <Link prefetch={false} href={`/vms/${encodeURIComponent(name)}/console`}
                            aria-label={`Open ${name} console`} title='Open console' className={action}>
                            <TerminalSquare className='size-4' />
                        </Link>
                        <RestartButtons vm={vm} onFeedback={onFeedback} onPowerChanged={onPowerChanged} />
                        <FloatingActionMenu
                            label={`More actions for ${name}`}
                            buttonClassName={action}
                            panelClassName='fixed z-[100] grid w-80 max-w-[calc(100vw_-_1rem)] gap-2 overflow-y-auto rounded-lg border border-ui-border bg-ui-panel p-2 shadow-xl'
                        >
                            {vm.can_rename && <button type='button' onClick={() => setRenaming(true)}
                                className={`${vmActionStyle} justify-start px-3 text-ui-text`}>
                                <Pencil className='size-4' /> Rename
                            </button>}
                            {canTransfer && vm.can_manage && <TransferActions vm={vm} choose={setTransfer} />}
                            {vm.name && <VMConnectLocally vmName={vm.name} className={`${vmActionStyle} w-full justify-start px-3 text-ui-text`} />}
                            {vm.name && <VMSudoPassword vmName={vm.name} compact triggerClassName={`${vmActionStyle} w-full justify-start px-3 text-ui-primary`} />}
                            <div data-vm-menu-keep-open>
                                <AddToOrganization vm={vm} onAdded={update} onFeedback={onFeedback} />
                            </div>
                            {vm.can_delete && <button type='button' onClick={() => setConfirmingDelete(true)} className={`${vmActionStyle} justify-start px-3 text-ui-danger`}>
                                <Trash2 className='h-4 w-4' /> Delete VM
                            </button>}
                        </FloatingActionMenu>
                    </div>}
                </div>
                {deleted && showDeletion && <div className='min-w-0 break-words border-t border-ui-border pt-2 text-xs text-ui-muted'>
                    <p>{expired
                        ? 'Recovery period ended. Permanent deletion is pending.'
                        : instanceMissing
                            ? `The VM record will be permanently deleted after ${formatUtcDateTime(vm.delete_after)}.`
                            : `Restore before ${formatUtcDateTime(vm.delete_after)}.`}</p>
                    <p className='mt-1 text-ui-muted'>{instanceMissing
                        ? 'The VM instance was already absent from its host. Its disk cannot be restored.'
                        : vm.deletion_error
                            ? 'Dashboard access is blocked. The host is retrying the shutdown.'
                            : 'The VM is disabled while scheduled for deletion.'}</p>
                    {vm.deletion_error && !instanceMissing && <p role='alert' className='mt-2 text-ui-text'>The host operation failed: {vm.deletion_error}</p>}
                </div>}
            </article>
            {transfer && <VmTransferDialog vm={vm} mode={transfer} close={() => setTransfer(undefined)}
                queued={message => { update(); onFeedback?.(message) }} />}
            {renaming && renamed && <VmRenameDialog vm={vm} close={() => setRenaming(false)} saved={renamed} />}
            {confirmingDelete && <DeleteVmDialog name={name} busy={busy} onCancel={() => setConfirmingDelete(false)} onConfirm={confirmation => void handleDelete(confirmation)} />}
        </>
    )
}

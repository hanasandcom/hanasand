'use client'

import { ChevronDown, Plus, Search, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import VmDeletionToggle from './vmDeletionToggle'
import VMRow from './vm'
import VmGroupActions from './vmGroupActions'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { DashboardPanel } from '../dashboard/ui'
import VmFiltersButton from './vmFilters'
import { defaultVmFilters, filterVms, type VmFilters } from '@/utils/vms/filterVms'
import { useVmActionFeedback, VmActionFeedback } from '@/components/vms/vmActionFeedback'
import VmCreateDialog from './vmCreateDialog'
import VmCreateForm from './vmCreateForm'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import useVmDiskFilter from './useVmDiskFilter'
import useVmInventory from './useVmInventory'
import HostFilterStatus from './hostFilterStatus'
import { vmCreatePermissionMessage } from './vmCreatePermissionMessage'
export default function VMs({ vms: serverVMs, initialNow, hostFilter }: { vms: VM[] | null, initialNow: number, hostFilter?: string }) {
    const { organizationId, organizationName, organizations,
        loading: organizationsLoading, unavailable: organizationsUnavailable } = useWorkspace()
    const { vms, setVms, unavailable: inventoryUnavailable, checkingEmpty: checkingEmptyInventory, update } = useVmInventory(serverVMs, organizationId)
    const [selection, setSelection] = useState<string[]>([])
    const [now, setNow] = useState(initialNow)
    const router = useRouter()
    const [showMissing, setShowMissing] = useState(false)
    const [showCreate, setShowCreate] = useState(false)
    const [searchOpen, setSearchOpen] = useState(false)
    const searchId = useId()
    const searchButton = useRef<HTMLButtonElement>(null)
    const searchInput = useRef<HTMLInputElement>(null)
    useEffect(() => { if (searchOpen) searchInput.current?.focus() }, [searchOpen])

    function closeSearch() {
        if (filters.name) {
            setFilters(previous => ({ ...previous, name: '' }))
            setSelection([])
        }
        setSearchOpen(false)
        searchButton.current?.focus()
    }

    const createFormId = useId()
    const [creating, setCreating] = useState(false)
    const [filters, setFilters] = useState<VmFilters>(() => ({ ...defaultVmFilters, name: hostFilter || '' }))
    const [showScheduledDeletions, setShowScheduledDeletions] = useState(false)
    const { diskState, diskTotalsMb, loadDiskMetrics } = useVmDiskFilter(organizationId)
    const { items, notify, dismiss } = useVmActionFeedback()
    const activeOrganization = organizations.find(organization => organization.id === organizationId)
    const hasOrganizationContext = Boolean(organizationId || organizationName)
    const canCreateInWorkspace = !hasOrganizationContext || (!organizationsLoading && !organizationsUnavailable && ['owner', 'admin'].includes(activeOrganization?.role || ''))
    const createPermissionMessage = vmCreatePermissionMessage(hasOrganizationContext, organizationsUnavailable, organizationsLoading)
    const scheduledDeletionCount = vms.filter(vm => Boolean(vm.deleted_at || vm.delete_after)).length
    const filteredVms = filterVms(vms, filters, diskTotalsMb)
    const scheduledVms = filteredVms.filter(vm => Boolean(vm.deleted_at || vm.delete_after))
    const currentVms = filteredVms.filter(vm => !vm.deleted_at && !vm.delete_after)
    const missing = currentVms.filter(vm => vm.instance_missing)
    const activeVms = currentVms.filter(vm => !vm.instance_missing)
    const visibleVms = showScheduledDeletions ? [...scheduledVms, ...activeVms] : activeVms
    const selected = activeVms.filter(vm => selection.includes(vm.name) && (vm.can_manage !== false || vm.can_delete))
    const editorOptions = Array.from(new Set(vms.flatMap(vm => vm.access_users || []))).sort((a, b) => a.localeCompare(b))

    useEffect(() => { setSelection([]) }, [organizationId])
    useEffect(() => {
        if (hostFilter) setFilters(current => ({ ...current, name: hostFilter }))
    }, [hostFilter])
    useEffect(() => {
        setNow(Date.now())
        const timer = setInterval(() => setNow(Date.now()), 60000)
        return () => clearInterval(timer)
    }, [])
    return (
        <DashboardPanel className='grid min-h-42 content-start gap-3 p-2'>
            <div className='mb-1 flex flex-wrap items-center justify-between gap-3'>
                <div>
                    <h2 className='text-base font-semibold text-ui-text'>Virtual machines</h2>
                    <p className='mt-1 text-sm text-ui-text/60'>{checkingEmptyInventory ? 'Checking VM inventory…'
                        : inventoryUnavailable && vms.length === 0 ? 'Virtual machines unavailable'
                            : visibleVms.length === vms.length ? `${vms.length} virtual machine${vms.length === 1 ? '' : 's'}`
                                : `${visibleVms.length} of ${vms.length} virtual machines`}</p>
                </div>
                <div className='ml-auto flex flex-wrap items-center justify-end gap-2'>
                    <button ref={searchButton} type='button' aria-label={searchOpen ? 'Close VM search' : 'Search virtual machines'}
                        aria-controls={searchId} aria-expanded={searchOpen}
                        onClick={() => searchOpen ? closeSearch() : setSearchOpen(true)}
                        className='inline-flex size-9 items-center justify-center rounded-full border border-ui-border bg-ui-panel text-ui-muted transition hover:bg-ui-raised hover:text-ui-text focus-visible:outline-ui-primary'>
                        {searchOpen ? <X aria-hidden className='size-4' /> : <Search aria-hidden className='size-4' />}
                    </button>
                    {scheduledDeletionCount > 0 && <VmDeletionToggle count={scheduledDeletionCount}
                        visible={showScheduledDeletions} toggle={() => setShowScheduledDeletions(show => !show)} />}
                    <VmFiltersButton filters={filters} onChange={next => { setSelection([]); setFilters(next) }}
                        editors={editorOptions} diskState={diskState} onOpen={loadDiskMetrics} />
                    <button type='button'
                        aria-label={showCreate ? 'Close VM creation controls' : 'Create VM'}
                        aria-haspopup='dialog' aria-expanded={showCreate} aria-controls={createFormId}
                        disabled={creating}
                        onClick={() => setShowCreate(open => !open)}
                        className={[
                            'flex h-9 w-9 items-center justify-center rounded-full border border-ui-border',
                            'bg-ui-panel text-ui-muted transition hover:bg-ui-raised hover:text-ui-text',
                            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary',
                            'disabled:cursor-not-allowed disabled:opacity-50',
                        ].join(' ')}
                    >
                        {showCreate ? <X className='h-4 w-4' aria-hidden='true' /> : <Plus className='h-4 w-4' aria-hidden='true' />}
                    </button>
                </div>
            </div>
            {hostFilter && filters.name === hostFilter && <HostFilterStatus host={hostFilter} clearFilter={() => setFilters(current => ({ ...current, name: '' }))} />}
            {hasOrganizationContext && !canCreateInWorkspace && createPermissionMessage && <p role='status' className='-mt-2 text-xs leading-5 text-ui-muted'>{createPermissionMessage}</p>}
            <VmCreateDialog open={showCreate} busy={creating} close={() => setShowCreate(false)}>
                <VmCreateForm id={createFormId} visible={showCreate}
                    organizationId={organizationId || null} canCreate={canCreateInWorkspace} permissionMessage={createPermissionMessage}
                    notify={notify} onCreating={setCreating} onCreated={(vm, name, skipped) => {
                        if (vm) setVms(current => [vm, ...current.filter(item => item.name !== name)])
                        setShowCreate(false)
                        const notice = skipped ? '&skipped=hanasand-desktop' : ''
                        router.push(`/vms/${encodeURIComponent(name)}/console?provisioning=1${notice}`)
                    }} />
                {items.filter(item => item.id === 'vm-create').map(item => <p key={item.id}
                    role={item.tone === 'error' ? 'alert' : 'status'} className='mt-3 text-sm text-ui-muted'>{item.message}</p>)}
            </VmCreateDialog>
            {inventoryUnavailable && <div role='status' className='flex flex-wrap items-center gap-x-2 text-sm text-ui-muted'>
                <span>{vms.length > 0 ? 'Couldn’t refresh. Showing the last loaded list.' : 'Couldn’t load virtual machines.'}</span>
                <button type='button' onClick={() => void update()} className='font-medium text-ui-primary hover:underline'>Try again</button>
            </div>}
            {checkingEmptyInventory && <p role='status' className='text-sm text-ui-muted'>Refreshing the VM inventory…</p>}
            <label hidden={!searchOpen} className='relative'>
                <Search aria-hidden='true' className='pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ui-muted' />
                <input ref={searchInput} id={searchId} type='search'
                    onKeyDown={event => {
                        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                            event.preventDefault()
                            closeSearch()
                        }
                    }} aria-label='Search virtual machines' placeholder='Search by name, IP, owner or organization'
                    value={filters.name} onChange={event => {
                        setSelection([])
                        setFilters({ ...filters, name: event.target.value })
                    }}
                    className='h-10 w-full rounded-xl border border-ui-border bg-ui-raised pl-9 pr-3 text-sm text-ui-text outline-none placeholder:text-ui-muted focus:border-ui-primary focus:ring-2 focus:ring-ui-primary/15' />
            </label>
            <VmGroupActions key={organizationId || 'personal'} visible={activeVms} selected={selected} select={setSelection}
                finished={(action, names) => {
                    setSelection(previous => previous.filter(name => !names.includes(name)))
                    if (names.length) {
                        const verb = { delete: 'scheduled for deletion', start: 'started', restart: 'restarted', stop: 'stopped' }[action]
                        notify(`${names.length} ${names.length === 1 ? 'VM' : 'VMs'} ${verb}.`)
                        if (action !== 'delete') setVms(current => current.map(vm => names.includes(vm.name)
                            ? { ...vm, status: action === 'stop' ? 'STOPPED' : 'RUNNING', status_reason: '' } : vm))
                    }
                    void update()
                }} />
            {vms.length > 0 ? (
                visibleVms.length > 0 ? <div className='grid gap-2'>
                    {visibleVms.map(vm => <VMRow canTransfer={canCreateInWorkspace}
                        update={update} key={vm.name} vm={vm} now={now} onFeedback={notify}
                        selected={selected.includes(vm)} toggle={() => setSelection(previous => previous.includes(vm.name)
                            ? previous.filter(item => item !== vm.name) : [...previous, vm.name])}
                        renamed={value => {
                            setVms(current => current.map(item => item.name === vm.name ? { ...item, display_name: value } : item))
                            notify(`Renamed ${vm.display_name || vm.name} to ${value}.`)
                            void update()
                        }}
                        onPowerChanged={status => setVms(current => current.map(item =>
                            item.name === vm.name ? { ...item, status, status_reason: '' } : item))}
                    />)}
                </div> : missing.length ? null : scheduledVms.length && !showScheduledDeletions ? (
                    <div className='rounded-xl border border-dashed border-ui-border bg-ui-canvas/50 px-4 py-8 text-center'>
                        <p className='text-sm font-medium text-ui-text'>Scheduled virtual machines are hidden.</p>
                        <p className='mt-1 text-sm text-ui-muted'>Use the scheduled-deletion button above to show them.</p>
                    </div>
                ) : <div className='rounded-xl border border-dashed border-ui-border bg-ui-canvas/50 px-4 py-8 text-center'>
                    <p className='text-sm font-medium text-ui-text'>No virtual machines match these filters.</p>
                    <button type='button' onClick={() => setFilters(defaultVmFilters)} className='mt-2 text-sm font-medium text-ui-primary hover:underline'>Clear filters</button>
                </div>
            ) : (
                <div className='flex flex-wrap gap-x-1 text-sm text-ui-muted'>
                    <span>VM controls are ready.</span>
                    <Link href='/s' className='font-semibold text-ui-primary underline underline-offset-4'>Create a project</Link>
                    <span>to provision one.</span>
                </div>
            )}
            {missing.length > 0 && <section className='grid gap-2 border-t border-ui-border pt-3'>
                <h2>
                    <button type='button' aria-expanded={showMissing} onClick={() => setShowMissing(open => !open)}
                        className='flex min-h-9 w-full items-center gap-2 text-left text-base font-semibold text-ui-text'>
                        Virtual machines missing on host
                        <span className='rounded-md bg-ui-raised px-2 py-0.5 text-xs font-medium text-ui-muted'>{missing.length}</span>
                        <ChevronDown className={`ml-auto size-4 shrink-0 text-ui-muted ${showMissing ? 'rotate-180' : ''}`} />
                    </button>
                </h2>
                {showMissing && missing.map(vm => <VMRow key={vm.name} vm={vm} now={now} update={update} onFeedback={notify} />)}
            </section>}
            <VmActionFeedback items={items} dismiss={dismiss} />
        </DashboardPanel>
    )
}

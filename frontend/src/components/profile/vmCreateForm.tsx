'use client'

import VmServiceTabs from './vmServiceTabs'
import VmSetupPrompt from './vmSetupPrompt'
import { usePromptFlow, VmProgress } from './vmPromptFlow'
import { type VmWebsitePlan } from '@/utils/vms/fetch/suggestVmSetup'
import { useEffect, useRef, useState } from 'react'
import { isVmGameServer, vmGameServers, vmMinecraftServerTypes, vmOperatingSystems, vmResourceOptions, vmServices } from '@/utils/vms/createOptions'
import type { NotifyVmAction } from '@/components/vms/vmActionFeedback'
import VmOperatingSystemPicker from './vmOperatingSystemPicker'
import VmResourcePicker from './vmResourcePicker'
import VmCustomResourceFields from './vmCustomResourceFields'
import VmGameSettings from './vmGameSettings'
import VmSetupFeedback from './vmSetupFeedback'
import VmWebsiteEditor from './vmWebsiteEditor'
import { getVmResourceAllocation, getVmResourceError } from '@/utils/vms/resourceAllocation'
import { fitVmGameResources } from '@/utils/vms/gameResourceSelection'
import { starterWebsitePlan } from '@/utils/vms/websiteStarter'
import { submitVmCreation } from './vmCreateSubmission'
export default function VmCreateForm({ id, visible, organizationId, canCreate, permissionMessage, notify, onCreating, onCreated }: {
    id: string
    visible: boolean
    organizationId: string | null
    canCreate: boolean
    permissionMessage: string
    notify: NotifyVmAction
    onCreating: (creating: boolean) => void
    onCreated: (vm: VM | undefined, name: string, skipped?: boolean) => void
}) {
    const nameInput = useRef<HTMLInputElement>(null)
    const [name, setName] = useState('')
    const [operatingSystem, setOperatingSystem] = useState<string>(vmOperatingSystems[0].id)
    const [resourcePlan, setResourcePlan] = useState<string>(vmResourceOptions[0].id)
    const [customCpu, setCustomCpu] = useState('2')
    const [customMemory, setCustomMemory] = useState('4')
    const [customDisk, setCustomDisk] = useState('40')
    const [selectedServices, setSelectedServices] = useState<string[]>([])
    const [customAptPackages, setCustomAptPackages] = useState<string[]>([])
    const [minecraftServerType, setMinecraftServerType] = useState<typeof vmMinecraftServerTypes[number]['id']>('PAPER')
    const [minecraftAddons, setMinecraftAddons] = useState<string[]>([])
    const [setupPrompt, setSetupPrompt] = useState('')
    const [setupSuggestion, setSetupSuggestion] = useState('')
    const [suggestedSetupKey, setSuggestedSetupKey] = useState('')
    const [websitePlan, setWebsitePlan] = useState<VmWebsitePlan>(starterWebsitePlan)
    const [projectFiles, setProjectFiles] = useState<Array<{ path: string, content: string }>>([])
    const flow = usePromptFlow(visible, id, name, setName)
    const [creating, setCreating] = useState(false)
    const [creationError, setCreationError] = useState('')
    const darwin = operatingSystem === 'puredarwin'
    const requiresLargePlan = operatingSystem === 'ubuntu-24.04-desktop'
    const requiresKaliDisk = operatingSystem === 'kali'
    const requiresFourGiB = projectFiles.length > 0 || (selectedServices.includes('minecraft-java') && ['FABRIC', 'QUILT', 'FORGE', 'NEOFORGE', 'FOLIA'].includes(minecraftServerType))
    const selectedGame = vmGameServers.find(game => selectedServices.includes(game.id))
    const minimumMemory = Math.max(requiresLargePlan ? 8 : 1, requiresFourGiB ? 4 : 1, selectedGame?.minMemoryGiB || 1)
    const minimumDisk = Math.max(requiresLargePlan ? 40 : requiresKaliDisk ? 30 : 20, selectedGame?.minDiskGiB || 20)
    const availableResources = vmResourceOptions.filter(option => option.id === 'custom' || (
        (!requiresLargePlan && !requiresKaliDisk || option.id === 'large')
        && Number.parseInt(option.memory, 10) >= minimumMemory
        && Number.parseInt(option.disk, 10) >= (selectedGame?.minDiskGiB || (requiresLargePlan || requiresKaliDisk ? minimumDisk : 0))))
    const currentResources = darwin ? { cpu: '1', memory: '4GiB', disk: '20GiB' } : getVmResourceAllocation(resourcePlan, customCpu, customMemory, customDisk)
    const resourceError = darwin ? '' : getVmResourceError(resourcePlan, customCpu, customMemory, customDisk, minimumMemory, minimumDisk)
        || (selectedGame && (Number.parseInt(currentResources.memory, 10) < minimumMemory || Number.parseInt(currentResources.disk, 10) < minimumDisk)
            ? `${selectedGame.label} needs at least ${minimumMemory} GB of memory and ${minimumDisk} GB of disk.` : '')
    const currentSetupKey = `${operatingSystem}\n${setupPrompt.trim()}`
    const unresolvedSetupPrompt = setupPrompt.trim().length >= 3 && suggestedSetupKey !== currentSetupKey
        && selectedServices.length === 0 && customAptPackages.length === 0

    useEffect(() => { if (visible) nameInput.current?.focus() }, [visible])

    function fitGameResources(gameId: string) {
        const game = vmGameServers.find(option => option.id === gameId)
        if (!game) return
        const fitted = fitVmGameResources(game, resourcePlan, customMemory, customDisk)
        setCustomMemory(fitted.memory)
        setCustomDisk(fitted.disk)
        setResourcePlan(fitted.plan)
    }

    function create(event: React.FormEvent) {
        return submitVmCreation(event, {
            canCreate, permissionMessage, resourceError, notify, onCreating,
            onCreated: (vm, value) => onCreated(vm, value, flow.skipped),
            name, operatingSystem, resources: currentResources, selectedServices, customAptPackages,
            minecraftServerType, minecraftAddons, websitePlan, projectFiles, organizationId,
            setCreationError, setCreating,
            reset: () => {
                flow.clear(); setName(''); setSelectedServices([]); setCustomAptPackages([])
                setMinecraftServerType('PAPER'); setMinecraftAddons([]); setSetupPrompt('')
                setSetupSuggestion(''); setWebsitePlan(starterWebsitePlan); setProjectFiles([])
                setSuggestedSetupKey('')
            },
        })
    }

    async function suggestSetup() {
        if (!canCreate || creating) return
        setSetupSuggestion('')
        setCreationError('')
        return flow.generate(setupPrompt, operatingSystem, plan => {
            if (plan.os === 'ubuntu-24.04-desktop') {
                setOperatingSystem(plan.os)
                if (resourcePlan !== 'custom') setResourcePlan('large')
            }
            const plannedGame = plan.services.find(isVmGameServer)
            const safeServices = operatingSystem === 'fedora-44' ? plan.services.filter(service => service !== 'nginx' && service !== 'website') : plan.services
            setSelectedServices(plannedGame ? safeServices.filter(service => !isVmGameServer(service) || service === plannedGame) : safeServices)
            if (plannedGame && plannedGame !== 'minecraft-java') fitGameResources(plannedGame)
            if (plan.services.includes('minecraft-java') && plan.minecraftServerType && ['FABRIC', 'QUILT', 'FORGE', 'NEOFORGE', 'FOLIA'].includes(plan.minecraftServerType) && resourcePlan === 'small') setResourcePlan('standard')
            setMinecraftAddons([])
            setCustomAptPackages(plan.aptPackages)
            setSetupSuggestion(operatingSystem === 'fedora-44' && safeServices.length !== plan.services.length ? `${plan.summary} Nginx and Website were omitted because Fedora 44 does not yet have a fixed Nginx package.` : plan.summary)
            setWebsitePlan(plan.website || starterWebsitePlan)
            setProjectFiles(plan.projectFiles || [])
            if (plan.os !== 'ubuntu-24.04-desktop' && plan.projectFiles?.length && resourcePlan === 'small') setResourcePlan('standard')
            if (plan.minecraftServerType) setMinecraftServerType(plan.minecraftServerType)
            setSuggestedSetupKey(`${plan.os}\n${setupPrompt.trim()}`)
        }, setSetupSuggestion)
    }
    if (flow.panel) return flow.panel
    if (creating) return <VmProgress text={`Requesting resources for ${name}…`} />
    return <form id={id} onSubmit={create} className={visible ? 'grid min-w-0 gap-4' : 'hidden'}>
        <div className='grid min-w-0 gap-3 md:grid-cols-[1fr_1fr_1.35fr]'>
            <label className='grid min-w-0 gap-1 text-sm text-ui-muted'>VM name
                <input ref={nameInput} value={name} onChange={event => setName(event.target.value)}
                    required pattern='[a-z][a-z0-9-]{0,61}[a-z0-9]' minLength={2} maxLength={63}
                    title='2–63 lowercase letters, numbers or hyphens, starting with a letter' disabled={creating}
                    className='h-11 w-full min-w-0 rounded-xl border border-ui-border bg-ui-raised px-3 text-ui-text' />
            </label>
            <VmOperatingSystemPicker creatingVm value={operatingSystem} onChange={value => {
                flow.clear(); setOperatingSystem(value)
                if (value === 'puredarwin') {
                    setSetupPrompt(''); setSetupSuggestion(''); setSuggestedSetupKey('')
                    setSelectedServices([]); setCustomAptPackages([]); setProjectFiles([])
                    setMinecraftAddons([]); setCreationError('')
                    return
                }
                if (value === 'fedora-44') setSelectedServices(current => current.filter(service => service !== 'nginx' && service !== 'website'))
                if (value !== 'ubuntu-24.04' && selectedServices.some(service => service.startsWith('game-'))) {
                    setSelectedServices(current => current.filter(service => !service.startsWith('game-')))
                    setSetupSuggestion('Dedicated game servers currently require Ubuntu 24.04. Choose the game again after switching back.')
                }
                if (setupPrompt.trim()) {
                    setSelectedServices([])
                    setMinecraftServerType('PAPER')
                    setWebsitePlan(starterWebsitePlan)
                    setProjectFiles([])
                }
                setCustomAptPackages([])
                setSuggestedSetupKey('')
                if (setupPrompt.trim()) setSetupSuggestion('The operating system changed. Generate the setup again to check package compatibility.')
                if ((value === 'ubuntu-24.04-desktop' || value === 'kali') && resourcePlan !== 'custom') setResourcePlan('large')
            }} disabled={creating} />
            {darwin ? <div className="grid gap-1 text-sm text-ui-muted">Resources
                <span className="flex h-11 items-center rounded-xl border border-ui-border px-3">1 vCPU · 4 GB · 20 GB disk</span>
            </div> : <VmResourcePicker value={resourcePlan} onChange={setResourcePlan} disabled={creating} availableOptions={availableResources} />}
        </div>
        {darwin ? <p className="text-sm text-ui-muted">Open Console to use the Argon desktop. Choose your password on first login.</p> : <>
        {resourcePlan === 'custom' && <VmCustomResourceFields cpu={customCpu} memory={customMemory} disk={customDisk} minimumMemory={minimumMemory} minimumDisk={minimumDisk} disabled={creating} onCpuChange={setCustomCpu} onMemoryChange={setCustomMemory} onDiskChange={setCustomDisk} />}
        <VmSetupPrompt visible={visible} value={setupPrompt} creating={creating} generate={suggestSetup}
            onChange={value => {
                flow.clear(); setSetupPrompt(value); setSelectedServices([]); setWebsitePlan(starterWebsitePlan)
                setProjectFiles([]); setCustomAptPackages([]); setSetupSuggestion(''); setSuggestedSetupKey('')
            }} />
        {(setupSuggestion || customAptPackages.length > 0) &&
            <VmSetupFeedback os={operatingSystem} suggestion={setupSuggestion} packages={customAptPackages} />}
        <div className='min-w-0'>
            <fieldset disabled={creating} className='min-w-0'>
                <legend className='sr-only'>Install services</legend>
                <VmServiceTabs selected={selectedServices} key={String(visible)}>{group =>
                    <div className='grid gap-2 sm:grid-cols-2 xl:grid-cols-4'>
                        {vmServices.filter(service => service.group === group).map(service => <label key={service.id} className='flex cursor-pointer items-start gap-2 rounded-lg border border-ui-border bg-ui-panel px-3 py-2.5'>
                            <input type='checkbox' checked={selectedServices.includes(service.id)} disabled={(operatingSystem === 'fedora-44' && ['nginx', 'website'].includes(service.id)) || (projectFiles.length > 0 && ['nodejs', 'website', 'minecraft-java'].includes(service.id)) || (projectFiles.length > 0 && isVmGameServer(service.id))} onChange={event => {
                                setSelectedServices(current => event.target.checked
                                    ? [...current.filter(id => !isVmGameServer(service.id) || !isVmGameServer(id)), service.id]
                                    : current.filter(id => id !== service.id))
                                if (service.id === 'minecraft-java' && event.target.checked && resourcePlan === 'small') setResourcePlan('standard')
                                if (service.id.startsWith('game-') && event.target.checked) {
                                    setOperatingSystem('ubuntu-24.04')
                                    fitGameResources(service.id)
                                }
                            }} className='mt-1 accent-ui-primary' />
                            <span className='grid'><span className='text-sm font-medium text-ui-text'>{service.label}</span><span className='text-xs text-ui-muted'>{operatingSystem === 'fedora-44' && ['nginx', 'website'].includes(service.id) ? 'Unavailable until Fedora provides a fixed Nginx package' : service.description}</span></span>
                        </label>)}
                    </div>
                }</VmServiceTabs>
            </fieldset>
            {selectedServices.includes('website') && <details className='mt-3'>
                <summary className='cursor-pointer text-sm text-ui-text'>Website settings</summary>
                <VmWebsiteEditor plan={websitePlan} onChange={setWebsitePlan} disabled={creating} />
            </details>}
            <VmGameSettings minecraft={selectedServices.includes('minecraft-java')} game={selectedGame}
                serverType={minecraftServerType} addons={minecraftAddons} setAddons={setMinecraftAddons}
                disabled={creating}
                onChange={type => {
                    setMinecraftServerType(type); setMinecraftAddons([])
                    if (resourcePlan === 'small' && ['FABRIC', 'QUILT', 'FORGE', 'NEOFORGE', 'FOLIA'].includes(type))
                        setResourcePlan('standard')
                }} />
        </div>
        </>}
        {!canCreate && permissionMessage && <p role='status' className='rounded-lg border border-ui-border bg-ui-panel px-3 py-2.5 text-sm leading-5 text-ui-muted'>{permissionMessage}</p>}
        {unresolvedSetupPrompt && <p className='text-xs text-ui-muted'>Press Enter to create the VM from your description.</p>}
        <button disabled={creating || Boolean(permissionMessage) || unresolvedSetupPrompt}
            aria-disabled={!canCreate || undefined}
            className={'h-10 w-fit justify-self-end rounded-lg bg-ui-primary px-5 text-sm font-semibold text-ui-on-primary '
                + 'disabled:opacity-50 '
                + (!canCreate ? 'cursor-not-allowed opacity-50' : '')}>
            Create VM</button>
        {creationError && <p role='alert' className='rounded-lg border border-ui-danger/25 bg-ui-danger/5 px-3 py-2.5 text-sm leading-5 text-ui-danger'>{creationError}</p>}
    </form>
}

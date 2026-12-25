'use client'

import VmSetupPrompt from './vmSetupPrompt'
import suggestVmSetup, { type VmWebsitePlan } from '@/utils/vms/fetch/suggestVmSetup'
import { useEffect, useRef, useState } from 'react'
import { isVmGameServer, vmGameServers, vmMinecraftServerTypes, vmOperatingSystems, vmResourceOptions, vmServiceTabs, vmServices } from '@/utils/vms/createOptions'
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
export default function VmCreateForm({
    id, visible, organizationId, canCreate, permissionMessage, notify, onCreating, onCreated, replacement,
}: {
    replacement?: VM
    id: string
    visible: boolean
    organizationId: string | null
    canCreate: boolean
    permissionMessage: string
    notify: NotifyVmAction
    onCreating: (creating: boolean) => void
    onCreated: (vm: VM | undefined, name: string) => void
}) {
    const nameInput = useRef<HTMLInputElement>(null)
    const [name, setName] = useState(replacement
        ? replacement.name.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 59) + '-new' : '')
    const [pickedOs, setPickedOs] = useState(false)
    const currentOs = [replacement?.config_image_os, replacement?.config_image_version].filter(Boolean).join(' ')
    const [operatingSystem, setOperatingSystem] = useState<string>(vmOperatingSystems[0].id)
    const [resourcePlan, setResourcePlan] = useState<string>(() => vmResourceOptions.find(option =>
        option.cpu === String(replacement?.limits_cpu)
        && parseInt(option.memory, 10) === parseInt(String(replacement?.limits_memory), 10))?.id || vmResourceOptions[0].id)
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
    const [suggestingSetup, setSuggestingSetup] = useState(false)
    const [creating, setCreating] = useState(false)
    const [creationError, setCreationError] = useState('')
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
    const currentResources = getVmResourceAllocation(resourcePlan, customCpu, customMemory, customDisk)
    const resourceError = getVmResourceError(resourcePlan, customCpu, customMemory, customDisk, minimumMemory, minimumDisk)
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
        if (replacement && !pickedOs) return event.preventDefault()
        return submitVmCreation(event, {
            canCreate, permissionMessage, resourceError, notify, onCreating, onCreated,
            name, operatingSystem, resources: currentResources, selectedServices, customAptPackages,
            minecraftServerType, minecraftAddons, websitePlan, projectFiles, organizationId,
            setCreationError, setCreating,
            reset: () => {
                setName(''); setSelectedServices([]); setCustomAptPackages([])
                setMinecraftServerType('PAPER'); setMinecraftAddons([]); setSetupPrompt('')
                setSetupSuggestion(''); setWebsitePlan(starterWebsitePlan); setProjectFiles([])
                setSuggestedSetupKey('')
            },
        })
    }

    async function suggestSetup() {
        setSuggestingSetup(true)
        setSetupSuggestion('')
        try {
            const plan = await suggestVmSetup(setupPrompt, operatingSystem)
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
            if (plan.projectFiles?.length && resourcePlan === 'small') setResourcePlan('standard')
            if (plan.minecraftServerType) setMinecraftServerType(plan.minecraftServerType)
            setSuggestedSetupKey(`${operatingSystem}\n${setupPrompt.trim()}`)
        } catch (error) {
            setSetupSuggestion(error instanceof Error ? error.message : 'Unable to suggest a VM setup.')
            setSuggestedSetupKey('')
        } finally { setSuggestingSetup(false) }
    }
    return <form id={id} onSubmit={create} className={visible ? 'grid gap-4 rounded-xl border border-ui-border bg-ui-canvas/50 p-4' : 'hidden'}>
        {replacement && <div>
            <h3 className='font-semibold'>Switch OS for {replacement.display_name || replacement.name}</h3>
            <p className='mt-1 text-sm text-ui-muted'>
                {currentOs && `Current OS: ${currentOs}. `}Choose an image for a new VM with a separate disk.
                The original stays intact. Files and services are not copied. Both VMs count toward your quota.
            </p>
        </div>}
        <div className='grid min-w-0 gap-3 md:grid-cols-[1fr_1fr_1.35fr]'>
            <label className='grid min-w-0 gap-1 text-sm text-ui-muted'>VM name
                <input ref={nameInput} value={name} onChange={event => setName(event.target.value)}
                    required pattern='[a-z][a-z0-9-]{0,61}[a-z0-9]' minLength={2} maxLength={63}
                    title='2–63 lowercase letters, numbers or hyphens, starting with a letter' disabled={creating}
                    className='h-11 w-full min-w-0 rounded-xl border border-ui-border bg-ui-raised px-3 text-ui-text' />
            </label>
            <VmOperatingSystemPicker value={replacement && !pickedOs ? '' : operatingSystem} onChange={value => {
                setPickedOs(true)
                setOperatingSystem(value)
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
            }} disabled={creating || suggestingSetup} />
            <VmResourcePicker value={resourcePlan} onChange={setResourcePlan} disabled={creating} availableOptions={availableResources} />
        </div>
        {resourcePlan === 'custom' && <VmCustomResourceFields cpu={customCpu} memory={customMemory} disk={customDisk} minimumMemory={minimumMemory} minimumDisk={minimumDisk} disabled={creating} onCpuChange={setCustomCpu} onMemoryChange={setCustomMemory} onDiskChange={setCustomDisk} />}
        {operatingSystem === 'ubuntu-24.04-desktop' && <p className='rounded-lg border border-ui-border bg-ui-panel px-3 py-2.5 text-xs leading-5 text-ui-muted'>After creation, open the VM's Access panel and use its SSH details with <code className='rounded bg-ui-raised px-1 py-0.5 text-ui-text'>-N -L 3389:127.0.0.1:3389</code> added. Then open Remote Desktop at <code className='rounded bg-ui-raised px-1 py-0.5 text-ui-text'>127.0.0.1:3389</code> and sign in with your VM username and password.</p>}
        <VmSetupPrompt value={setupPrompt} creating={creating} busy={suggestingSetup} generate={suggestSetup}
            onChange={value => {
                setSetupPrompt(value); setSelectedServices([]); setWebsitePlan(starterWebsitePlan)
                setProjectFiles([]); setCustomAptPackages([]); setSetupSuggestion(''); setSuggestedSetupKey('')
            }} />
        {(setupSuggestion || customAptPackages.length > 0) &&
            <VmSetupFeedback os={operatingSystem} suggestion={setupSuggestion} packages={customAptPackages} />}
        <details key={String(visible)} className='min-w-0'>
            <summary className='w-fit cursor-pointer text-sm font-medium text-ui-muted hover:text-ui-text'>Or select manually</summary>
            <fieldset disabled={creating || suggestingSetup} className='mt-3 grid min-w-0 gap-2'>
                <legend className='sr-only'>Install services</legend>
                {vmServiceTabs.flatMap(tab => tab.groups).map(group => <details key={group}
                    className='rounded-lg border border-ui-border px-3'>
                    <summary className='cursor-pointer py-2.5 text-sm font-medium text-ui-text'>{group}</summary>
                    <div className='grid gap-2 pb-3 sm:grid-cols-2 xl:grid-cols-4'>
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
                </details>)}
            </fieldset>
            {selectedServices.includes('website') && <details className='mt-3'>
                <summary className='cursor-pointer text-sm text-ui-text'>Website settings</summary>
                <VmWebsiteEditor plan={websitePlan} onChange={setWebsitePlan} disabled={creating} />
            </details>}
            <VmGameSettings minecraft={selectedServices.includes('minecraft-java')} game={selectedGame}
                serverType={minecraftServerType} addons={minecraftAddons} setAddons={setMinecraftAddons}
                disabled={creating || suggestingSetup}
                onChange={type => {
                    setMinecraftServerType(type); setMinecraftAddons([])
                    if (resourcePlan === 'small' && ['FABRIC', 'QUILT', 'FORGE', 'NEOFORGE', 'FOLIA'].includes(type))
                        setResourcePlan('standard')
                }} />
        </details>
        {!canCreate && permissionMessage && <p role='status' className='rounded-lg border border-ui-border bg-ui-panel px-3 py-2.5 text-sm leading-5 text-ui-muted'>{permissionMessage}</p>}
        {unresolvedSetupPrompt && <p role='status' className='text-xs leading-5 text-ui-muted'>
            Press Enter to generate a setup or clear the description to create a blank VM.</p>}
        <button disabled={creating || suggestingSetup || Boolean(permissionMessage) || unresolvedSetupPrompt
            || Boolean(replacement && !pickedOs)}
        aria-disabled={!canCreate || undefined}
        className={'h-10 rounded-lg bg-ui-primary px-4 text-sm font-semibold text-ui-on-primary disabled:opacity-50 '
                + (!canCreate ? 'cursor-not-allowed opacity-50' : '')}>
            {creating ? 'Creating VM…' : replacement ? 'Create replacement VM' : 'Create VM'}</button>
        {creationError && <p role='alert' className='rounded-lg border border-ui-danger/25 bg-ui-danger/5 px-3 py-2.5 text-sm leading-5 text-ui-danger'>{creationError}</p>}
    </form>
}

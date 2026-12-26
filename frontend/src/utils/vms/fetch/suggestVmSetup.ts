import { vmMinecraftServerTypes, type VmMinecraftServerType } from '../createOptions'

export type VmWebsiteImage = { url: string, alt: string, caption: string }
export type VmWebsitePlan = { title: string, tagline: string, sections: Array<{ heading: string, body: string }>, gallery?: VmWebsiteImage[], contactEmail?: string }
export type VmSetupPlan = {
    suggestedName?: string
    skippedHanasand?: boolean
    os?: string
    summary: string
    services: string[]
    aptPackages: string[]
    website: VmWebsitePlan | null
    minecraftServerType: VmMinecraftServerType | null
    projectFiles: Array<{ path: string, content: string }> | null
}

export default async function suggestVmSetup(prompt: string, os: string, suggestName = false): Promise<VmSetupPlan> {
    const response = await fetch('/api/backend/vm/setup-plan', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, os, ...(suggestName ? { suggestName } : {}) }),
        signal: AbortSignal.timeout(90_000),
    })
    const result = await response.json().catch(() => ({})) as Partial<VmSetupPlan> & { packages?: unknown; error?: string }
    if (!response.ok || typeof result.summary !== 'string' || !Array.isArray(result.services)) {
        throw new Error(typeof result.error === 'string' ? result.error : 'Unable to suggest a VM setup.')
    }
    return {
        suggestedName: typeof result.suggestedName === 'string' ? result.suggestedName : '',
        skippedHanasand: result.skippedHanasand === true,
        os: result.os === 'ubuntu-24.04-desktop' ? result.os : os,
        summary: result.summary,
        services: result.services.filter((service): service is string => typeof service === 'string'),
        aptPackages: Array.isArray(result.packages) ? result.packages.filter((packageName): packageName is string => typeof packageName === 'string') : [],
        website: result.website && typeof result.website === 'object'
            ? { ...(result.website as VmWebsitePlan), gallery: (result.website as VmWebsitePlan).gallery || [], contactEmail: (result.website as VmWebsitePlan).contactEmail || '' }
            : null,
        minecraftServerType: vmMinecraftServerTypes.some(server => server.id === result.minecraftServerType) ? result.minecraftServerType as VmMinecraftServerType : null,
        projectFiles: Array.isArray(result.projectFiles)
            ? result.projectFiles.filter((file): file is { path: string, content: string } => Boolean(file) && typeof file.path === 'string' && typeof file.content === 'string')
            : null,
    }
}

import { isPreviewName } from './preview.ts'
import { warmReserve } from '#utils/vms/warmReserve.ts'
import { reserveName } from '#utils/vms/nginxInstances.ts'
import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'
import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { loadSQL } from '#utils/loadSQL.ts'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import hasHanasandInternalRouteAccess from '#utils/auth/organizationPageAccess.ts'
import hasInternalToken from '#utils/auth/internalToken.ts'
import syncUserCertificatesToVm from '#utils/vms/syncUserCertificatesToVm.ts'
import config from '#constants'
import { internalHostFetch } from '#utils/vms/hostTransport.ts'
import { enqueueVmProvisionOnHost, supportedVmOperatingSystems, waitForVmProvisionOnHost, vmProvisionTimeoutForOptions, type VmProvisionOptions } from '#utils/vms/provisionOnHost.ts'
import { provisionLocalLxdInstance, updateLocalLxdConfig } from '#utils/vms/lxd.ts'
import { clearLocalProvisionState, localProvisionFailureReason, setLocalProvisionState } from '#utils/vms/localProvisionState.ts'
import recordLog from '#utils/logs/recordLog.ts'
import { redactLogText } from '#utils/logs/redact.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { compatibleApps } from '#utils/vms/desktopSetup.ts'
import { isSupportedSetupService, supportedSetupServices } from '#utils/vms/supportedSetupServices.ts'
import { normalizeDnfPackages, normalizeUbuntuAptPackages } from '#utils/vms/ubuntuAptPackages.ts'
import { isVmWebsitePlan, renderVmWebsite } from '#utils/vms/website.ts'
import { normalizeNextjsProjectFiles } from '#utils/vms/nextjsProject.ts'
import { minecraftAddonLoader, normalizeMinecraftAddons } from '#utils/vms/minecraftAddons.ts'
import { gameServerCatalog, isGameServerService } from '#utils/vms/gameServers.ts'
import { nixosSupportsService } from '#utils/vms/nixosSetup.ts'

export default async function postVM(req: FastifyRequest, res: FastifyReply) {
    const body = req.body as {
        name: string
        owner?: string
        created_by?: string
        access_users?: string[]
        provision_local?: boolean
        organization_id?: string | null
        os?: VmProvisionOptions['os']
        resources?: VmProvisionOptions['resources']
        services?: VmProvisionOptions['services']
        minecraft_eula_accepted?: boolean
        minecraft_server_type?: VmProvisionOptions['minecraftServerType']
        minecraft_addons?: unknown
        custom_apt_packages?: unknown
        custom_dnf_packages?: unknown
        website?: unknown
        project_files?: unknown
        deployment_preview?: boolean
        automatic_starter_name?: boolean | 'retry'
    } ?? {}
    const { access_users } = body
    let name = body.name
    let owner = body.owner
    let created_by = body.created_by

    const internal = hasInternalToken(req)
    let actorId: string | null = null
    let canAssignOwner = internal
    if (!internal) {
        const { valid, id } = await tokenWrapper(req, res)
        if (!valid || !id) {
            return res.status(401).send({ error: 'Unauthorized.' })
        }
        const { valid: validRole } = await hasHanasandInternalRouteAccess(req)
        canAssignOwner = validRole
        actorId = id
        owner = validRole ? owner || id : id
        created_by = validRole ? created_by || id : id
    }

    if (!name || !owner || !created_by) {
        return res.status(400).send({ error: 'Missing required fields' })
    }
    const preview = body.deployment_preview === true
    if (preview !== isPreviewName(name) || (preview && (!actorId || owner!==actorId || created_by!==actorId ||
        body.organization_id || body.provision_local===false || access_users?.length || body.automatic_starter_name))) {
        return res.status(400).send({ error: 'Previews require a new private machine in your personal workspace.' })
    }
    if (reserveName.test(name) || warmReserve.test(name)) {
        return res.status(400).send({ error: 'Choose another VM name. This name is reserved.' })
    }
    if (owner.toLowerCase() === 'ownerless') {
        return res.status(400).send({ error: 'Choose a real VM owner.' })
    }

    if (body.organization_id !== undefined && body.organization_id !== null
        && (typeof body.organization_id !== 'string' || !body.organization_id.trim())) {
        return res.status(400).send({ error: 'Choose a valid organization.' })
    }
    const organizationId = typeof body.organization_id === 'string' ? body.organization_id.trim() : null
    if (organizationId) {
        if (!actorId) return res.status(400).send({ error: 'Organization assignment requires an authenticated user.' })
        const organization = await run(`
            SELECT o.id
            FROM organizations o
            JOIN organization_members m ON m.organization_id = o.id
            WHERE o.id = $1 AND o.status = 'active'
              AND m.user_id = $2 AND m.status = 'active' AND m.role IN ('owner', 'admin')
            LIMIT 1
        `, [organizationId, actorId])
        if (!organization.rows[0]) return res.status(403).send({ error: 'An organization owner or admin must create VMs.' })
    }

    const provisionOptions = normalizeProvisionOptions(body.os, body.resources, body.services,
        body.minecraft_eula_accepted, body.minecraft_server_type, body.minecraft_addons, body.custom_apt_packages,
        body.website, body.project_files, body.custom_dnf_packages, preview)
    if (!provisionOptions) return res.status(400).send({ error: 'Choose a supported operating system and services.' })
    if (!internal && (await run('SELECT 1 FROM billing_free_accounts WHERE user_id=$1', [owner])).rowCount) {
        const size = provisionOptions.resources
        if (size && (size.cpu !== '1' || parseInt(size.memory) > 2 || parseInt(size.disk) > 20))
            return res.status(400).send({ error: 'Choose 1 CPU, up to 2 GiB memory and up to 20 GiB disk for a free instance.' })
    }
    if (provisionOptions.os === 'puredarwin' && config.vm_host_id !== 'inspur') return res.status(503).send({ error: 'PureDarwin requires Inspur.' })
    if (!canAssignOwner && !/^[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(name)) return res.status(400).send({ error: 'Use 2–63 lowercase letters, numbers or hyphens, starting with a letter.' })

    try {
        const automatic = (body.automatic_starter_name === true || body.automatic_starter_name === 'retry') && !internal && body.provision_local !== false
            && /^sandbox-[a-f0-9]{6}$/.test(name)
        if (automatic && body.automatic_starter_name === true && process.env.VM_NGINX_POOL_SIZE && !config.lxd_project) {
            const { preparedStarterName } = await import('#utils/vms/nginxPool.ts')
            name = await preparedStarterName(provisionOptions).catch(() => undefined) || name
        }
        return await vmLifecycleLock(name, async () => {
            if (canAssignOwner && !automatic) await run(`
            DELETE FROM vms
            WHERE name = $1
              AND deleted_at IS NULL
              AND owner IN ('ownerless', 'anonymous')
              AND EXISTS (
                  SELECT 1
                  FROM vms owned
                  WHERE LOWER(owned.name) = LOWER($1)
                    AND owned.name <> $1
                    AND owned.owner NOT IN ('ownerless', 'anonymous')
              )
        `, [name])

            const existingResult = await run(`
            SELECT name, owner, created_by, access_users, primary_host, organization_id, deleted_at,
                   EXISTS (SELECT 1 FROM vm_details d WHERE d.name = vms.name) AS has_vm_details
            FROM vms
            WHERE LOWER(name) = LOWER($1)
            ORDER BY
                CASE WHEN owner IN ('ownerless', 'anonymous') THEN 1 ELSE 0 END,
                CASE WHEN name = $1 THEN 0 ELSE 1 END
            LIMIT 1
        `, [name])
            const existing = existingResult.rows[0] as {
                name: string
                owner: string
                created_by: string
                access_users: string[]
                primary_host: string
                organization_id?: string | null
                deleted_at?: string | null
                has_vm_details: boolean
            } | undefined

            // Automatic selections can race. Never reuse, update or transfer an existing VM.
            if ((automatic || preview) && existing) return res.status(409).send({ error: 'VM already exists.' })
            if (existing?.deleted_at) return res.status(409).send({ error: 'This VM is scheduled for deletion. Restore it before making changes.' })
            if (existing && (existing.organization_id ?? null) !== organizationId) return res.status(409).send({ error: 'A VM with the name already exists in another workspace.' })

            if (existing && !canAssignOwner) {
                if (existing.owner !== actorId || existing.has_vm_details || body.provision_local === false) return res.status(409).send({ error: 'VM already exists.' })
                await queueVmProvision(name, existing.primary_host, provisionOptions, [existing.owner, existing.created_by, ...(existing.access_users ?? [])], req.log, req.id)
                return res.status(201).send(existing)
            }

            if (existing) {
                const nextOwner = owner === 'ownerless' || owner === 'anonymous' ? existing.owner : owner
                const nextCreatedBy = created_by === 'unknown' ? existing.created_by : created_by
                const nextAccessUsers = (access_users ?? []).length ? access_users : existing.access_users

                const result = await run(`
                UPDATE vms
                SET name = $1,
                    owner = $2,
                    created_by = $3,
                    access_users = $4,
                    primary_host = $6
                WHERE name = $5
                RETURNING *
            `, [name, nextOwner, nextCreatedBy, JSON.stringify(nextAccessUsers ?? []), existing.name, existing.primary_host])

                if (body.provision_local !== false) await queueVmProvision(name, existing.primary_host, provisionOptions, [nextOwner, nextCreatedBy, ...(nextAccessUsers ?? [])], req.log, req.id)

                await recordSystemEvent(req, {
                    actionType: 'vm.access.updated',
                    actorId,
                    targetType: 'vm',
                    targetId: name,
                    organizationId,
                    context: {
                        owner: nextOwner,
                        creator: nextCreatedBy,
                        accessUsers: nextAccessUsers ?? [],
                        previousOwner: existing.owner,
                        previousCreator: existing.created_by,
                        previousAccessUsers: existing.access_users ?? [],
                    },
                })

                return res.status(201).send(result.rows[0])
            }

            if (canAssignOwner) await run(`
            UPDATE vms
            SET name = $1
            WHERE LOWER(name) = LOWER($1)
              AND name <> $1
              AND NOT EXISTS (SELECT 1 FROM vms WHERE name = $1)
        `, [name])

            const query = organizationId
                ? `INSERT INTO vms (name, owner, created_by, access_users, organization_id, created_at)
                   SELECT $1, $2, $3, $4, $5, NOW()
                   WHERE EXISTS (
                       SELECT 1 FROM organization_members
                       WHERE organization_id = $5 AND user_id = $2 AND status = 'active' AND role IN ('owner', 'admin')
                   )
                   ON CONFLICT (name) DO NOTHING RETURNING *`
                : canAssignOwner
                    ? await loadSQL('insertVM.sql')
                    : 'INSERT INTO vms (name, owner, created_by, access_users, created_at) VALUES ($1, $2, $3, $4, NOW()) ON CONFLICT (name) DO NOTHING RETURNING *'
            const result = await run(query, organizationId
                ? [name, owner, created_by, JSON.stringify(access_users ?? []), organizationId]
                : [name, owner, created_by, JSON.stringify(access_users ?? [])])
            if (!result.rows.length) {
                if (organizationId) {
                    const organizationAccess = await run(`
                        SELECT 1 FROM organizations o
                        JOIN organization_members m ON m.organization_id = o.id
                        WHERE o.id = $1 AND o.status = 'active' AND m.user_id = $2
                          AND m.status = 'active' AND m.role IN ('owner', 'admin')
                        LIMIT 1
                    `, [organizationId, actorId])
                    if (!organizationAccess.rows[0]) return res.status(403).send({ error: 'An organization owner or admin must create VMs.' })
                }
                return res.status(409).send({ error: 'VM already exists' })
            }

            const assignedVm = await run('UPDATE vms SET primary_host = $2 WHERE name = $1 RETURNING *', [name, config.vm_host_id])
            if (!assignedVm.rows[0]) throw new Error('VM primary host assignment did not update the new VM.')
            if (!preview && body.provision_local !== false) await queueVmProvision(name, config.vm_host_id, provisionOptions, [owner, created_by, ...(access_users ?? [])], req.log, req.id)

            await recordSystemEvent(req, {
                actionType: 'vm.created',
                actorId,
                targetType: 'vm',
                targetId: name,
                organizationId,
                context: {
                    owner,
                    creator: created_by,
                    ...(preview ? { purpose:'deployment-preview' } : {}),
                    accessUsers: access_users ?? [],
                    setup: {
                        operatingSystem: provisionOptions.os,
                        resources: provisionOptions.resources,
                        services: provisionOptions.services,
                        ...(provisionOptions.dnfPackages?.length ? { additionalDnfPackages: provisionOptions.dnfPackages } : {}),
                        ...(provisionOptions.aptPackages?.length ? { additionalUbuntuPackages: provisionOptions.aptPackages } : {}),
                        ...(provisionOptions.minecraftServerType ? { minecraftServerType: provisionOptions.minecraftServerType } : {}),
                        ...(provisionOptions.minecraftAddons?.length ? { minecraftAddons: provisionOptions.minecraftAddons } : {}),
                        minecraftEulaAccepted: provisionOptions.minecraftEulaAccepted,
                    },
                    ...(organizationId ? { organizationId } : {}),
                },
            })

            if (preview) await queueVmProvision(name, config.vm_host_id, provisionOptions, [owner], req.log, req.id)
            return res.status(201).send(assignedVm.rows[0])
        })
    } catch (error) {
        if ((error as { code?: string }).code === 'P0429') return res.status(429).send({ error: 'VM and container limit reached.' })
        req.log.error({ err: error, vmName: name }, 'Unable to create or provision VM.')
        void recordVmProvisioningError(name || 'unknown', error, 'create_or_provision')
        if (error instanceof VmProvisionQueueError) return res.status(503).send({ error: error.message })
        return res.status(500).send({ error: 'Internal server error' })
    }
}

async function queueVmProvision(name: string, host: string, options: VmProvisionOptions, userIds: string[], logger: FastifyRequest['log'], requestId: string) {
    if (config.lxd_project) {
        setLocalProvisionState(name, { status: 'Provisioning', status_reason: 'Preparing the selected VM setup' })
        void provisionLocalLxdInstance(name, options).then(() => {
            clearLocalProvisionState(name)
        }).catch(error => {
            const status_reason = localProvisionFailureReason(error)
            setLocalProvisionState(name, { status: 'Error', status_reason })
            void updateLocalLxdConfig(name, { 'user.hanasand.provisioning_state': JSON.stringify({ status: 'Error', status_reason }) }).catch(() => {})
            logger.error({
                requestId, vmName: name, phase: 'create_or_provision',
                error: redactLogText(error instanceof Error ? error.message : String(error)).slice(0, 500),
            }, 'Unable to provision VM on its assigned host.')
            void recordVmProvisioningError(name, error, 'create_or_provision')
        })
        return
    }
    try {
        await enqueueVmProvisionOnHost(host, name, internalHostFetch, options)
    } catch {
        throw new VmProvisionQueueError('The VM host could not start this setup. Try again in a moment.')
    }
    void waitForVmProvisionOnHost(host, name, internalHostFetch, { timeoutMs: vmProvisionTimeoutForOptions(options) }).then(async () => {
        if (options.os === 'puredarwin') return
        await syncUserCertificatesToVm({ vmName: name, userIds }).catch(error => {
            void recordVmProvisioningError(name, error, 'certificate_sync')
        })
    }).catch(error => {
        logger.error({ err: error, vmName: name }, 'VM provisioning did not complete on its assigned host.')
        void recordVmProvisioningError(name, error, 'create_or_provision')
    })
}

class VmProvisionQueueError extends Error {}

export function normalizeProvisionOptions(
    os: unknown, resources: unknown, services: unknown, minecraftEulaAccepted: unknown, minecraftServerType: unknown,
    minecraftAddonsInput: unknown, customAptPackages: unknown, website: unknown, projectFilesInput?: unknown, customDnfPackages?: unknown, preview = false,
): VmProvisionOptions | null {
    if (os !== undefined && (typeof os !== 'string' || !supportedVmOperatingSystems.some(supported => supported === os))) return null
    if (resources !== undefined && !isSupportedResourceAllocation(resources)) return null
    if (services !== undefined && (!Array.isArray(services) || services.length > supportedSetupServices.length || services.some(service => !isSupportedSetupService(service)))) return null
    const dnf = ['fedora-44', 'almalinux-9', 'rocky-9', 'centos-stream-10'].includes(String(os))
    const nix = os === 'nixos-26.05'
    const selectedAptPackages = nix ? normalizeDnfPackages(customAptPackages) : normalizeUbuntuAptPackages(customAptPackages)
    if (!selectedAptPackages) return null
    const dnfPackages = normalizeDnfPackages(customDnfPackages)
    if (!dnfPackages || (dnf ? selectedAptPackages.length : dnfPackages.length)) return null
    const selectedServices = [...new Set((services || []) as NonNullable<VmProvisionOptions['services']>)]
    if (!compatibleApps(os, selectedServices)) return null
    if (nix && selectedServices.some(service => !nixosSupportsService(service))) return null
    if (selectedServices.includes('minecraft-java') !== (minecraftEulaAccepted === true)) return null
    const selectedGameServers = selectedServices.filter(isGameServerService)
    if (selectedGameServers.length > 1 || (selectedGameServers.length && selectedServices.includes('minecraft-java'))) return null
    if (selectedGameServers.length && (os || 'ubuntu-24.04') !== 'ubuntu-24.04') return null
    const selectedResources = (resources || { cpu: '1', memory: '2GiB', disk: '10GiB' }) as NonNullable<VmProvisionOptions['resources']>
    const selectedMinecraftType = (minecraftServerType || 'PAPER') as NonNullable<VmProvisionOptions['minecraftServerType']>
    const selectedMinecraftAddons = normalizeMinecraftAddons(minecraftAddonsInput, selectedMinecraftType)
    if (!selectedMinecraftAddons || (selectedMinecraftAddons.length && !selectedServices.includes('minecraft-java'))
        || (selectedMinecraftAddons.length && !minecraftAddonLoader(selectedMinecraftType))) return null
    const memoryGiB = Number.parseInt(selectedResources.memory, 10)
    const diskGiB = Number.parseInt(selectedResources.disk, 10)
    if (selectedGameServers.some(id => {
        const game = gameServerCatalog.find(entry => entry.id === id)
        return !game || memoryGiB < game.minMemoryGiB || diskGiB < game.minDiskGiB
    })) return null
    if (selectedServices.includes('minecraft-java') && ['FABRIC', 'QUILT', 'FORGE', 'NEOFORGE', 'FOLIA'].includes(selectedMinecraftType)
        && (memoryGiB < 4 || diskGiB < 20)) return null
    if (os === 'ubuntu-24.04-desktop' && (memoryGiB < 8 || diskGiB < 40)) return null
    if (nix && (selectedServices.length || selectedAptPackages.length) && (memoryGiB < 4 || diskGiB < 20)) return null
    if (os === 'puredarwin' && (selectedServices.length || selectedAptPackages.length || dnfPackages.length
        || memoryGiB < 4 || diskGiB < 20)) return null
    if (os === 'kali' && diskGiB < 30) return null
    const supportedMinecraftTypes = new Set(['PAPER', 'VANILLA', 'FABRIC', 'QUILT', 'FORGE', 'NEOFORGE', 'PURPUR', 'FOLIA'])
    if (minecraftServerType !== undefined && (typeof minecraftServerType !== 'string' || !supportedMinecraftTypes.has(minecraftServerType))) return null
    if (minecraftServerType !== undefined && !selectedServices.includes('minecraft-java')) return null
    if (website !== undefined && website !== null && !isVmWebsitePlan(website)) return null
    if (website && !selectedServices.includes('website')) return null
    const nextjsProjectFiles = projectFilesInput === undefined ? undefined : normalizeNextjsProjectFiles(projectFilesInput)
    if (projectFilesInput !== undefined && (!nextjsProjectFiles || !selectedServices.includes('nodejs'))) return null
    if (nextjsProjectFiles?.length && (memoryGiB < (preview ? 2 : 4) || diskGiB < 20)) return null
    const selectedOs = (os || 'ubuntu-24.04') as VmProvisionOptions['os']
    return {
        os: selectedOs,
        resources: selectedResources,
        services: selectedServices,
        ...(dnfPackages.length ? { dnfPackages } : {}),
        ...(selectedAptPackages.length ? { aptPackages: selectedAptPackages } : {}),
        minecraftEulaAccepted: minecraftEulaAccepted === true,
        ...(selectedServices.includes('minecraft-java') ? { minecraftServerType: selectedMinecraftType } : {}),
        ...(selectedMinecraftAddons.length ? { minecraftAddons: selectedMinecraftAddons } : {}),
        ...(website ? { websiteHtml: renderVmWebsite(website) } : {}),
        ...(nextjsProjectFiles ? { nextjsProjectFiles } : {}),
    }
}

function isSupportedResourceAllocation(value: unknown): value is NonNullable<VmProvisionOptions['resources']> {
    if (!value || typeof value !== 'object') return false
    const resources = value as Record<string, unknown>
    if (typeof resources.cpu !== 'string' || typeof resources.memory !== 'string' || typeof resources.disk !== 'string') return false
    const key = `${resources.cpu}:${resources.memory}:${resources.disk}`
    if (['1:2GiB:10GiB', '2:4GiB:20GiB', '4:8GiB:40GiB'].includes(key)) return true
    const gib = (value: string) => /^[1-9][0-9]*GiB$/.test(value) ? Number(value.slice(0, -3)) : 0
    const disk = gib(resources.disk)
    const memory = gib(resources.memory)
    return /^[1-9][0-9]*$/.test(resources.cpu) && Number(resources.cpu) <= 32
        && memory >= 1 && memory <= 128 && disk >= 20 && disk <= 1024
}

async function recordVmProvisioningError(vmName: string, error: unknown, phase: string) {
    await recordLog({
        level: 'error',
        message: `VM provisioning ${phase} failed for ${vmName}: ${error instanceof Error ? error.message : String(error)}`,
        metadata: {
            category: 'vm_provisioning_error',
            vmName,
            phase,
        },
    }).catch(() => {})
}

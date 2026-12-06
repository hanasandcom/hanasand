import type { BuildingLevelData } from '@/utils/studioBuildings'
import type { ReactNode } from 'react'

function StatValue({ loading, children, width = 'w-16' }: { loading: boolean; children: ReactNode; width?: string }) {
    return loading
        ? <span aria-hidden='true' className={`block h-4 ${width} animate-pulse rounded bg-ui-border/70`} />
        : children ?? 'Unavailable'
}

export function WagonStats({ trip }: { trip: NonNullable<BuildingLevelData['wagonTrip']> }) {
    return <><div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Wagon rewards · each</dt><dd className='mt-1 inline-flex flex-wrap items-center gap-x-3 gap-y-1'><span className='inline-flex items-center gap-1'>{trip.wood.toLocaleString()} <ResourceIcon resource='wood' /></span><span className='inline-flex items-center gap-1'>{trip.wheat.toLocaleString()} <ResourceIcon resource='food' /></span><span className='inline-flex items-center gap-1'>{trip.gold.toLocaleString()} <ResourceIcon resource='gold' /></span></dd></div>
        <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Wagons</dt><dd className='mt-1'>{trip.slots} slots · {Math.floor(trip.durationSeconds / 3600)}h {Math.floor(trip.durationSeconds % 3600 / 60)}m per trip</dd></div></>
}
export default function BuildingStats({ stats, loading = false, level, buildingType, buildingId }: { stats: BuildingLevelData | undefined; loading?: boolean; level: number; buildingId?: string; buildingType?: 'town' | 'defense' | 'resource' | 'decoration' }) {
    if (loading) return <div role='status' aria-label='Loading building statistics' aria-busy='true' className='mt-4 grid gap-2 rounded-lg border border-ui-border bg-ui-canvas p-3'>
        <span aria-hidden='true' className='h-6 w-full animate-pulse rounded bg-ui-border/70' />
        <span aria-hidden='true' className='h-6 w-3/5 animate-pulse rounded bg-ui-border/70' />
    </div>
    if (buildingType === 'decoration') return <dl className='mt-4 grid grid-cols-2 gap-3 rounded-lg border border-ui-border bg-ui-canvas p-3 text-sm'><div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Type</dt><dd className='mt-1'>Decoration</dd></div><div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Footprint</dt><dd className='mt-1'>{buildingId === 'stone-statue' || buildingId === 'hero-statue' ? '2 × 2 tiles' : '1 tile'}</dd></div></dl>
    const production = stats && ['food', 'wood', 'gold', 'gem'].includes(stats.resource ?? '') && typeof stats.productionRate === 'number' && typeof stats.capacity === 'number'
        ? { rate: stats.productionRate, capacity: stats.capacity, resource: stats.resource!, period: stats.productionPeriodSeconds } : undefined
    const value = (content: ReactNode, width?: string) => <StatValue loading={loading} width={width}>{content}</StatValue>
    return <dl role={loading ? 'status' : undefined} aria-label={loading ? 'Loading building statistics' : undefined} aria-busy={loading} className='mt-4 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 rounded-lg border border-ui-border bg-ui-canvas p-3 text-sm sm:grid-cols-[repeat(3,minmax(0,1fr))] lg:grid-cols-[repeat(5,minmax(0,1fr))] [&>div]:min-w-0'>
        <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Level</dt><dd className='mt-1'>{level}</dd></div>
        {level !== 0 && <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Hitpoints</dt><dd className='mt-1'>{value(stats?.hitpoints?.toLocaleString())}</dd></div>}
        {level === 0 ? null : buildingType === 'defense' ? <>
            <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Base damage / hit</dt><dd className='mt-1'>{value(stats?.attackDamage?.toLocaleString())}</dd></div>
            <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Attack type</dt><dd className='mt-1'>{value(stats?.attackStyle === 'single' ? 'Single target' : stats?.attackStyle === 'splash' ? 'Splash' : stats?.attackStyle === 'none' ? 'Does not attack' : undefined, 'w-24')}</dd></div>
            <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Targets</dt><dd className='mt-1'>{value(stats?.attackTargets === 'both' ? 'Air and ground' : stats?.attackTargets === 'air' ? 'Air' : stats?.attackTargets === 'ground' ? 'Ground' : stats?.attackTargets === 'none' ? 'None' : undefined, 'w-20')}</dd></div>
            {stats?.attackStyle !== 'none' && <>
                <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Attack range</dt><dd className='mt-1'>{value(stats?.attackRange != null ? `${stats.attackRange.toLocaleString()} m` : undefined)}</dd></div>
                <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Attack cooldown</dt><dd className='mt-1'>{value(stats?.attackCooldownSeconds != null ? `${stats.attackCooldownSeconds.toLocaleString()} s` : undefined)}</dd></div>
                <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Splash radius</dt><dd className='mt-1'>{value(stats?.splashRadius != null ? `${stats.splashRadius.toLocaleString()} m` : undefined)}</dd></div>
            </>}
        </> : buildingType === 'resource' ? <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Production</dt><dd className='mt-1'>{value(production && <span className='inline-flex items-center gap-1'>{production.rate} <ResourceIcon resource={production.resource} /> / {production.period === 3600 ? 'hr' : 'min'}</span>)}</dd></div> : null}
        {production && <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Capacity</dt><dd className='mt-1 inline-flex items-center gap-1'>{production.capacity} <ResourceIcon resource={production.resource} /></dd></div>}
        {!production && loading && buildingType === 'resource' && <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>Capacity</dt><dd className='mt-1'>{value(undefined)}</dd></div>}
        {stats?.wagonTrip && <WagonStats trip={stats.wagonTrip} />}
        <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>XP</dt><dd className='mt-1 inline-flex items-center gap-1'><span role='img' aria-label='experience' className='inline-block h-6 w-6 shrink-0 bg-contain bg-center bg-no-repeat' style={{ backgroundImage: 'url(/buildings/ui/experience-v1.png)' }} />{value(stats?.xpReward?.toLocaleString())}</dd></div>
        <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>{level === 0 ? 'Repair cost' : 'Cost to reach level'}</dt><dd className='mt-1'><UpgradeCost stats={stats} loading={loading} /></dd></div>
        <div><dt className='text-xs text-[#676770] dark:text-[#95959e]'>{level === 0 ? 'Repair time' : 'Upgrade time'}</dt><dd className='mt-1'>{value(stats?.upgradeTime)}</dd></div>
    </dl>
}

function UpgradeCost({ stats, loading }: { stats: BuildingLevelData | undefined; loading: boolean }) {
    if (loading) return <StatValue loading width='w-24'>{null}</StatValue>
    const options = stats?.upgradeCostOptions
    if (options?.length) return <span className='inline-flex flex-wrap items-center gap-x-2 gap-y-1'>
        {options.map((cost, index) => <span key={Object.keys(cost).join(':')} className='inline-flex items-center gap-1'>
            {index > 0 && <span>or</span>}
            {Object.entries(cost).map(([resource, amount]) => <span key={resource} className='inline-flex items-center gap-1'>{amount.toLocaleString()} {['food', 'wood', 'gold', 'gem'].includes(resource) ? <ResourceIcon resource={resource} /> : <span>{resource}</span>}</span>)}
        </span>)}
    </span>
    const costs = stats?.upgradeCostResources
    if (!costs) return <>{stats?.upgradeCost ?? 'Unavailable'}</>
    const resources = Object.entries(costs)
    if (resources.length === 0) return <>Free</>
    return <span className='inline-flex flex-wrap items-center gap-x-3 gap-y-1'>
        {resources.map(([resource, amount]) => <span key={resource} className='inline-flex items-center gap-1'>
            {amount.toLocaleString()} {['food', 'wood', 'gold', 'gem'].includes(resource) ? <ResourceIcon resource={resource} /> : <span>{resource}</span>}
        </span>)}
    </span>
}

function ResourceIcon({ resource }: { resource: string }) {
    const position = resource === 'wood' ? 'right top' : resource === 'gold' ? 'left top' : resource === 'gem' ? 'right bottom' : 'left bottom'
    return <span role='img' aria-label={resource} className='inline-block h-5 w-5 shrink-0' style={{ backgroundImage: 'url(/buildings/ui/resource-icons-v1.png)', backgroundSize: '200% 200%', backgroundPosition: position }} />
}

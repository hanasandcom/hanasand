import Link from 'next/link'
import type { Entry } from './buildingPreviewDetails'

export default function StructureStats(
    { entry, level }: { entry: Entry; level: number },
) {
    const economy = entry.economy
    if (!economy) {
        return (
            <section
                aria-label={`${entry.name} game details`}
                className='mt-4 grid grid-cols-2 gap-3 rounded-lg border border-ui-border bg-ui-canvas p-3 text-sm sm:grid-cols-4'
            >
                <Stat label='Rarity' value={entry.rarity ?? 'Rare'} />
                <Stat label='Level' value={`${level} / ${entry.max_level ?? 10}`} />
                <Stat label='Hitpoints' value='Balancing in progress' />
                <Stat label='Production' value='Balancing in progress' />
                <Stat
                    label='Spawn biomes'
                    value={(entry.spawn_biomes ?? [entry.biome].filter(Boolean)).join(
                        ', ',
                    ) ||
            'Unspecified'}
                    wide
                />
            </section>
        )
    }
    const hpFactor = 1 + Math.max(0, level - 1) * 0.28
    const productionFactor = 1 + Math.max(0, level - 1) * 0.22
    const lootFactor = 1 + Math.max(0, level - 1) * 0.3
    const fmt = (value: number) => Math.round(value).toLocaleString('en-US')
    const resources = (values: Record<string, number>, factor: number) =>
        Object.entries(values)
            .filter(([, value]) => value > 0)
            .map(([key, value]) => `${fmt(value * factor)} ${resourceName(key)}`)
            .join(' · ')
    return (
        <section
            aria-label={`${entry.name} game details`}
            className='mt-4 rounded-lg border border-ui-border bg-ui-canvas p-3 text-sm'
        >
            <dl className='grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 lg:grid-cols-5'>
                <Stat
                    label='Rarity'
                    value={entry.rarity ?? 'Rare'}
                    rarity={entry.rarity}
                />
                <Stat label='Level' value={`${level} / ${entry.max_level ?? 10}`} />
                <Stat label='Hitpoints' value={fmt(economy.hitpoints * hpFactor)} />
                <Stat
                    label='Production / hour'
                    value={resources(economy.production_per_hour, productionFactor)}
                    wide
                />
                <Stat
                    label='Loot on defeat'
                    value={resources(economy.loot_per_victory, lootFactor)}
                    wide
                />
                <Stat
                    label='Spawn biomes'
                    value={(entry.spawn_biomes ?? [entry.biome].filter(Boolean)).join(
                        ', ',
                    ) ||
            'Unspecified'}
                    wide
                />
            </dl>
            <p className='mt-3 border-t border-ui-border pt-2 text-xs text-ui-secondary'>
                Level stats scale by: HP {economy.level_scaling.hitpoints}; production
                {' '}
                {economy.level_scaling.production}. {economy.loot_note}
            </p>
            {entry.mega_structure && (
                <p className='mt-2 text-xs font-semibold text-ui-primary'>
                    Mega structure · {resources(economy.loot_per_victory, 1)}{' '}
                    level 10 reward
                </p>
            )}
            {!!entry.enemy_roster?.length && (
                <section
                    aria-label={`${entry.name} defenders and inhabitants`}
                    className='mt-3 border-t border-ui-border pt-3'
                >
                    <h3 className='text-xs text-[#676770] dark:text-[#95959e]'>
                        Defenders and inhabitants
                    </h3>
                    <ul className='mt-1 flex flex-wrap gap-2'>
                        {entry.enemy_roster.map((id) => {
                            const count = entry.army_composition?.find(
                                (unit) => unit.character_id === id,
                            )?.count
                            const label = id
                                .split('-')
                                .slice(-2)
                                .join(' ')
                                .replace(/\b\w/g, (letter) => letter.toUpperCase())
                            const role = entry.encounter_roles?.[id]
                            return (
                                <li key={id}>
                                    <Link
                                        href={`/studio/enemies/characters/${id}`}
                                        className={[
                                            'inline-flex rounded-md border border-ui-border px-2 py-1 text-xs text-ui-primary',
                                            'hover:bg-ui-canvas',
                                        ].join(' ')}
                                    >
                                        {count ? `${count} × ` : ''}
                                        {label}
                                        {role ? ` · ${role}` : ''}
                                    </Link>
                                </li>
                            )
                        })}
                    </ul>
                </section>
            )}
        </section>
    )
}

function resourceName(key: string) {
    return (
        (
            {
                gold: 'gold',
                lumber: 'lumber',
                wheat: 'wheat',
                xp_bottles: 'XP bottles',
                scrolls: 'scrolls',
                emeralds: 'emeralds',
                pearls: 'pearls',
            } as Record<string, string>
        )[key] ?? key
    )
}

function Stat({
    label,
    value,
    wide = false,
    rarity,
}: {
    label: string;
    value: string;
    wide?: boolean;
    rarity?: string;
}) {
    const tone = rarity === 'Legendary'
        ? 'text-amber-300'
        : rarity === 'Mythic'
            ? 'text-fuchsia-300'
            : rarity === 'Epic'
                ? 'text-violet-300'
                : rarity === 'Rare'
                    ? 'text-sky-300'
                    : 'text-ui-primary'
    return (
        <div
            className={`min-w-0 ${
                wide ? 'col-span-2 sm:col-span-2 lg:col-span-2' : ''
            }`}
        >
            <dt className='text-xs text-[#676770] dark:text-[#95959e]'>{label}</dt>
            <dd className={`mt-1 leading-snug ${rarity ? tone : 'text-ui-primary'}`}>
                {value}
            </dd>
        </div>
    )
}

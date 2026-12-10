'use client'

import { useEffect, useState } from 'react'
import ReferenceModelPreview from './ReferenceModelPreview'
import { shopModelStudies } from './shopModelStudies'

const references = [
    ['airdefense', 'Air defense'],
    ['archertower', 'Archer tower'],
    ['barracks', 'Barracks'],
    ['boat', 'Boat'],
    ['castle', 'Main castle'],
    ['clancastle', 'Clan castle'],
    ['farm', 'Farm'],
    ['firemites', 'Firemites'],
    ['goldmine', 'Gold mine'],
    ['hiddentesla', 'Hidden tesla'],
    ['inferno', 'Inferno'],
    ['lumbermill', 'Lumbermill'],
    ['marketplace', 'Marketplace'],
    ['scouttower', 'Scout tower'],
    ['townhouse', 'Townhouse'],
    ['wall', 'Wall'],
    ['wizardtower', 'Wizard tower'],
    ['xbow', 'X-bow'],
] as const

// Only add models here after they are verified against the exact reference.
const referenceModels: Record<string, { mesh: string; triangles: number }> = {}

const initialReferences: Record<string, string> = {
    'air-defense': 'airdefense',
    'archer-tower': 'archertower',
    barracks: 'barracks',
    boat: 'boat',
    'main-castle': 'castle',
    'clan-castle': 'clancastle',
    farm: 'farm',
    'gold-mine': 'goldmine',
    lumberyard: 'lumbermill',
    'scout-tower': 'scouttower',
    wall: 'wall',
    'wizard-tower': 'wizardtower',
}

export default function BuildingReferences({ initialSelected }: { initialSelected?: string }) {
    const [selected, setSelected] = useState(
        initialReferences[initialSelected ?? ''] ?? 'clancastle',
    )
    const [level, setLevel] = useState('1')
    useEffect(() => {
        setSelected(initialReferences[initialSelected ?? ''] ?? 'clancastle')
        setLevel('1')
    }, [initialSelected])
    const entry = references.find(([id]) => id === selected)!
    const alternate = level.startsWith('alternate-')
    const alternateNumber = level.endsWith('2') ? 2 : 1
    const alternateLevel = level.includes('ruin') ? 0 : 1
    const image = alternate
        ? `clancastle_demolished${alternateNumber === 2 ? '_2' : ''}-${alternateLevel}`
        : `${selected}-${level}`
    const description = alternate
        ? `Clan castle, ${alternateLevel === 0 ? 'ruined' : 'level 1'} reference ${alternateNumber}`
        : `${entry[1]}, level ${level}`

    return (
        <section
            aria-label='Building reference artwork'
            className='rounded-xl border border-ui-border bg-ui-panel p-4'
        >
            <h2 className='text-xl font-semibold'>Building reference artwork</h2>
            <p className='mt-1 text-sm text-ui-secondary'>
                Original artwork for each building and level.
            </p>
            <div className='mt-4 grid gap-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]'>
                <div>
                    <label htmlFor='reference-building' className='block text-sm font-medium'>
                        Building
                    </label>
                    <select
                        id='reference-building'
                        value={selected}
                        onChange={event => {
                            setSelected(event.target.value)
                            setLevel('1')
                        }}
                        className='mt-1 w-full rounded-md border border-ui-border bg-ui-canvas p-2'
                    >
                        {references.map(([id, name]) => (
                            <option key={id} value={id}>
                                {name}
                            </option>
                        ))}
                    </select>
                    <div
                        role='group'
                        aria-label='Reference level'
                        className='mt-4 flex flex-wrap gap-2'
                    >
                        {Array.from({ length: 10 }, (_, index) => String(index + 1)).map(value => (
                            <button
                                key={value}
                                type='button'
                                aria-pressed={level === value}
                                onClick={() => setLevel(value)}
                                className={[
                                    'rounded-md border px-3 py-1.5',
                                    level === value
                                        ? 'border-ui-primary bg-ui-primary/10'
                                        : 'border-ui-border hover:bg-ui-canvas',
                                ].join(' ')}
                            >
                                {value}
                            </button>
                        ))}
                        {selected === 'clancastle' &&
                            [
                                ['alternate-ruin-1', 'Ruins 1'],
                                ['alternate-ruin-2', 'Ruins 2'],
                                ['alternate-level-1', 'Level 1 reference 1'],
                                ['alternate-level-2', 'Level 1 reference 2'],
                            ].map(([value, label]) => (
                                <button
                                    key={value}
                                    type='button'
                                    aria-pressed={level === value}
                                    onClick={() => setLevel(value)}
                                    className={[
                                        'rounded-md border px-3 py-1.5',
                                        level === value
                                            ? 'border-ui-primary bg-ui-primary/10'
                                            : 'border-ui-border hover:bg-ui-canvas',
                                    ].join(' ')}
                                >
                                    {label}
                                </button>
                            ))}
                    </div>
                </div>
                <div className='grid items-start gap-4 sm:grid-cols-2'>
                    <figure>
                        <img
                            src={`/buildings/reference-sprites/${image}.png`}
                            alt={description}
                            className='mx-auto block max-h-128 max-w-full rounded-lg'
                        />
                        <figcaption className='mt-2 text-sm text-ui-secondary'>
                            {description}
                        </figcaption>
                    </figure>
                    <div>
                        <h3 className='mb-2 font-medium'>
                            3D model
                            {!referenceModels[image] && shopModelStudies[image]
                                ? ' (work in progress)'
                                : ''}
                        </h3>
                        <ReferenceModelPreview
                            model={referenceModels[image] ?? shopModelStudies[image]}
                            description={description}
                        />
                    </div>
                </div>
            </div>
        </section>
    )
}

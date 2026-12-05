'use client'

import { useRef } from 'react'
import { ListFilter } from 'lucide-react'
import type { BuildingSort } from './buildingSort'

const options: { value: BuildingSort, label: string }[] = [
    { value: 'alphabetical', label: 'Alphabetical' },
    { value: 'castle', label: 'Castle level' },
    { value: 'type', label: 'Building type' },
]

export default function BuildingSortMenu({ value, onChange }: { value: BuildingSort, onChange: (value: BuildingSort) => void }) {
    const menu = useRef<HTMLDetailsElement>(null)
    return <details ref={menu} className='relative' onKeyDown={event => { if (event.key === 'Escape' && menu.current?.open) { menu.current.open = false; menu.current.querySelector('summary')?.focus() } }}>
        <summary aria-label='Sort buildings' title='Sort buildings' className='grid cursor-pointer list-none place-items-center rounded-md p-2 text-ui-secondary hover:bg-ui-canvas hover:text-ui-primary [&::-webkit-details-marker]:hidden'>
            <ListFilter aria-hidden='true' className='h-4 w-4' />
        </summary>
        <div role='group' aria-label='Sort buildings by' className='absolute right-0 top-full z-30 mt-1 min-w-40 rounded-lg border border-ui-border bg-ui-panel p-1 shadow-lg'>
            {options.map(option => <button key={option.value} type='button' aria-pressed={value === option.value} onClick={() => { onChange(option.value); if (menu.current) menu.current.open = false }} className={`block w-full rounded-md px-3 py-2 text-left text-sm ${value === option.value ? 'bg-ui-primary/10 font-semibold text-ui-primary' : 'text-ui-secondary hover:bg-ui-canvas hover:text-ui-primary'}`}>
                {option.label}
            </button>)}
        </div>
    </details>
}

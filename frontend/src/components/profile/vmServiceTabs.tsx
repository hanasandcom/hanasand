import { useId, useState, type ReactNode } from 'react'
import { Code2, Database, Globe, Gamepad2 } from 'lucide-react'
import { isVmServiceAvailableOnOs, vmServiceTabs, vmServices } from '@/utils/vms/createOptions'

const icons = { Development: Code2, Data: Database, Web: Globe, 'Game servers': Gamepad2 }

export default function VmServiceTabs({ selected, os, children }: {
    selected: string[]
    os: string
    children: (group: string) => ReactNode
}) {
    const groups = vmServiceTabs.flatMap(tab => tab.groups).filter(group =>
        vmServices.some(service => service.group === group && isVmServiceAvailableOnOs(service.id, os)))
    const prefix = useId()
    const [active, setActive] = useState(-1)
    return <div className={active < 0 ? 'min-w-0' : 'grid min-w-0 gap-3'}>
        <div role='tablist' aria-label='Service categories'
            className='flex min-w-0 overflow-x-auto rounded-full bg-ui-raised p-1'>
            {groups.map((group, index) => {
                const Icon = icons[group as keyof typeof icons]
                const count = vmServices.filter(service => service.group === group && selected.includes(service.id)).length
                const current = active === index
                return <button type='button' role='tab' key={group} id={`${prefix}-tab-${index}`}
                    aria-controls={`${prefix}-panel-${index}`} aria-selected={current} aria-expanded={current} tabIndex={current || (active < 0 && index === 0) ? 0 : -1}
                    onClick={() => setActive(current ? -1 : index)}
                    onKeyDown={event => {
                        const next = event.key === 'Home' ? 0 : event.key === 'End' ? groups.length - 1
                            : event.key === 'ArrowRight' ? (index + 1) % groups.length
                                : event.key === 'ArrowLeft' ? (index + groups.length - 1) % groups.length : -1
                        if (next < 0) return
                        event.preventDefault()
                        setActive(next)
                        document.getElementById(`${prefix}-tab-${next}`)?.focus()
                    }}
                    className={`relative flex h-9 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 text-xs font-medium transition-colors focus-visible:outline-offset-[-2px] sm:basis-0 sm:text-sm
                        ${current ? 'bg-ui-panel text-ui-text shadow-sm ring-1 ring-ui-border' : 'text-ui-muted hover:text-ui-text'}`}>
                    {index > 0 && !current && active !== index - 1 &&
                        <span aria-hidden='true' className='absolute left-0 h-4 w-px bg-ui-border' />}
                    <Icon aria-hidden='true' className='hidden size-4 sm:block' />
                    {group}
                    {count > 0 && <span className='rounded-full bg-ui-primary/10 px-1.5 text-xs text-ui-primary'>{count}</span>}
                </button>
            })}
        </div>
        {groups.map((group, index) => <div key={group} role='tabpanel' id={`${prefix}-panel-${index}`}
            aria-labelledby={`${prefix}-tab-${index}`} hidden={active !== index}>
            {active === index && children(group)}
        </div>)}
    </div>
}

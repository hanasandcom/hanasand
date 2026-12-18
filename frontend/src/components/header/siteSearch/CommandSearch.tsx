'use client'

import { createContext, useContext, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { useDashboardSidebarNavigation } from '@/components/dashboard/useDashboardSidebarNavigation'
import { useDashboardSidebarVmPresence } from '@/components/dashboard/useDashboardSidebarVmPresence'
import { commandRoutes, defaultCommandIndex, matchCommand } from './commandRoutes'

const context = createContext<{ routes: ReturnType<typeof commandRoutes>, navigate: (href: string) => void } | null>(null)
const emptySheets: Array<{ label: string, href: string }> = []

export function CommandSearch({ id, close, children }: { id: string, close: () => void, children: ReactNode }) {
    const { organizations, organizationId } = useWorkspace()
    const { links } = useDashboardSidebarNavigation({
        access: { id }, organizations, organizationId, hasVMs: useDashboardSidebarVmPresence(id),
        initialThesisSheets: emptySheets, pathname: usePathname(), searchParams: useSearchParams(),
    })
    const router = useRouter()
    const routes = commandRoutes(links, Boolean(id))
    return <context.Provider value={{ routes, navigate: href => { close(); router.push(href) } }}>{children}</context.Provider>
}

export function useCommandSearch(value: string, attached: boolean, ask: () => void, blocked: boolean, clear: () => void) {
    const command = useContext(context)
    const [selection, setSelection] = useState<{ value: string, href: string } | null>(null)
    const matches = useMemo(() => command ? matchCommand(command.routes, value, attached) : [], [command, value, attached])
    const options = [...matches, { href: '', label: 'Ask AI' }]
    const manual = selection?.value === value ? options.findIndex(item => item.href === selection.href) : -1
    const selected = manual < 0 ? defaultCommandIndex(matches) : manual
    function choose(index: number) {
        const href = options[index]?.href
        if (!href || !command) {
            if (!blocked) ask()
            return
        }
        clear()
        command.navigate(href)
    }
    function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
        if (!matches.length || event.shiftKey || event.nativeEvent.isComposing) return false
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            const next = (selected + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
            setSelection({ value, href: options[next].href })
        } else if (event.key === 'Enter') choose(selected)
        else return false
        event.preventDefault()
        return true
    }
    const list = matches.length ? <div aria-label='Pages and AI' className='mb-2 rounded-xl border border-ui-border bg-ui-panel p-1'>
        {options.map(({ href, label }, index) => <button key={href} type='button'
            disabled={!href && blocked} aria-current={index === selected}
            className={'flex w-full justify-between rounded-lg px-3 py-2 text-sm disabled:opacity-50 hover:bg-ui-raised '
                + (index === selected ? 'bg-ui-raised text-ui-text' : 'text-ui-muted')}
            onClick={() => choose(index)}>
            <span>{label}</span><span className='truncate pl-2 text-xs'>{href || 'Use this as a prompt'}</span>
        </button>)}
    </div> : null
    return { handleKey, list, enabled: Boolean(command), reset: () => setSelection(null) }
}

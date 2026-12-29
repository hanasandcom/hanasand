'use client'

import { lazy, Suspense, useEffect, useState } from 'react'
import { Box, ExternalLink, Search, Server, SquareTerminal, X } from 'lucide-react'
import { getHostOverview, type HostOverview } from '@/utils/sshKeys'
import { aiClientRequest } from '@/utils/ai/client'
import { terminalRows, type TerminalTarget } from './terminalInventory'

const ShareShell = lazy(() => import('./workspaceShareShell'))

export function WorkspaceTerminalPanel({ conversation, repos, shares, signedIn }: {
    conversation: AIConversation | null, repos: AIImportedRepo[], shares: Share[], signedIn: boolean
}) {
    const [query, search] = useState('')
    const [searching, showSearch] = useState(false)
    const [hosts, setHosts] = useState<HostOverview[]>([])
    const [targets, setTargets] = useState<AgentVmTarget[]>([])
    const [loading, setLoading] = useState(signedIn)
    const [error, setError] = useState('')
    const [shell, setShell] = useState<TerminalTarget>()
    const storage = 'ai-terminal-recent:' + conversation?.id
    const [recent, setRecent] = useState<string[]>(() => {
        try {
            const ids = JSON.parse(sessionStorage.getItem(storage) || '[]')
            if (Array.isArray(ids) && ids.every(id => typeof id === 'string')) return ids
        } catch { /* Session storage disabled. */ }
        return []
    })
    useEffect(() => {
        if (!signedIn) return
        let active = true
        const inventory = aiClientRequest('/vms/agent/targets', { cache: 'no-store' }).then(async response => {
            if (!response.ok) throw Error()
            const data = await response.json()
            if (!Array.isArray(data.targets)) throw Error()
            if (active) setTargets(data.targets)
        }).catch(() => { if (active) setError('Could not refresh machines.') })
        const physical = getHostOverview().then(data => { if (active) setHosts(data.hosts) }).catch(error => {
            if (active && error?.status !== 403) setError('Could not refresh hosts.')
        })
        void Promise.all([inventory, physical]).then(() => { if (active) setLoading(false) })
        return () => { active = false }
    }, [signedIn])
    const available: TerminalTarget[] = signedIn ? [
        ...hosts.map(host => ({ id: host.id, name: host.name, kind: 'Host', state: host.status,
            href: '/system/console?host=' + encodeURIComponent(host.id) })),
        ...targets.map(vm => ({ id: vm.id, name: vm.name, state: vm.status,
            kind: /container|lxc/i.test(vm.type) ? 'Container' : 'VM', href: '/vms/' + encodeURIComponent(vm.id) + '/console' })),
        ...repos.map(repo => ({ id: repo.id, name: repo.fullName, kind: 'Repository', share: shares.find(s => s.id === repo.id) })),
        ...shares.filter(s => s.alias && !repos.some(repo => repo.id === s.id) && !targets.some(vm => vm.id === s.alias))
            .map(share => ({ id: share.id, name: share.alias, kind: 'Workspace', share })),
    ] : []
    const rows = terminalRows(available, conversation?.messages || [], query, recent)
    function remember(target: TerminalTarget) {
        const id = target.kind + ':' + target.id
        const next = [id, ...recent.filter(value => value !== id)]
        setRecent(next)
        if (conversation?.id) try { sessionStorage.setItem(storage, JSON.stringify(next)) } catch { /* Optional history. */ }
    }
    return <section aria-label='Terminals' className='min-w-0 space-y-2'>
        <div className='flex items-center justify-between gap-2'>
            {searching ? <input autoFocus aria-label='Search terminals' placeholder='Search terminals' value={query}
                className='min-w-0 flex-1 rounded-lg border border-ui-border bg-ui-panel px-2 py-1.5 text-sm'
                onChange={e => search(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { search(''); showSearch(false) } }} />
                : <h3 className='text-sm font-medium text-ui-text'>Terminals</h3>}
            <button type='button' className='grid size-8 place-items-center rounded-lg text-ui-muted hover:bg-ui-panel hover:text-ui-text'
                aria-label={searching ? 'Close search' : 'Search terminals'} onClick={() => { search(''); showSearch(!searching) }}>
                {searching ? <X size={16} /> : <Search size={16} />}
            </button>
        </div>
        {signedIn && shell && <Suspense fallback='Connecting…'><ShareShell key={shell.id} target={shell} close={() => setShell(undefined)} /></Suspense>}
        {error && <p role='alert' className='text-xs text-ui-muted'>{error}</p>}
        {!rows.length && <p className='py-5 text-center text-xs text-ui-muted'>{loading ? 'Loading terminals…' : query ? 'No matching terminals.' : signedIn ? 'No terminals available.' : 'Sign in to see your terminals.'}</p>}
        {rows.map((row, index) => {
            const Icon = row.kind === 'Host' || row.kind === 'VM' ? Server : row.kind === 'Container' ? Box : SquareTerminal
            const style = 'flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-ui-panel'
            const label = <><Icon className='shrink-0 text-ui-muted' size={16} />
                <span className='min-w-0 flex-1 truncate'>{row.name}<span className='block truncate text-xs text-ui-muted'>{row.kind}{row.state && ' · ' + row.state}</span></span></>
            return <div key={row.kind + ':' + row.id}>
                {(index === 0 || (row.rank < 0 && rows[index-1].rank >= 0)) &&
                    <h4 className='px-2 py-1 text-xs text-ui-muted'>{row.rank >= 0 ? 'This chat' : 'Available'}</h4>}
                {row.href ? <a href={row.href} target='_blank' rel='noopener noreferrer' className={style} onClick={() => remember(row)}>
                    {label}<ExternalLink size={13} className='text-ui-muted' />
                </a> : row.kind !== 'History' ? <button type='button' className={style} onClick={() => { remember(row); setShell(row) }}>{label}</button> : null}
                {row.output && <details className='px-2 text-xs text-ui-muted'>
                    <summary className='cursor-pointer py-1'>{row.kind === 'History' ? row.name + ' · ' : ''}Last output</summary>
                    <pre className='max-h-52 overflow-auto whitespace-pre-wrap wrap-anywhere'>{row.output}</pre>
                </details>}
            </div>
        })}
    </section>
}

import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { useVmConsoleSession } from '@/components/vms/useVmConsoleSession'
import type { ProjectStartupTiming } from '@/components/vms/consoleStartupTiming'
import { completedStages } from '../workbench/projectProgress'

type ConsoleProps = { vm: string, running: boolean, owner?: string, createStartedAt?: string,
    hasConsoleReady?: boolean, priorReadyCount?: number, priorReconnectCount?: number,
    verifyPwd?: boolean, onTiming?: (timing: ProjectStartupTiming) => void }

export function ProjectConsole(props: ConsoleProps) {
    const { organizationId, loading, switching, switchOrganization } = useWorkspace()
    const [attempt, retry] = useState(0)
    if (loading || switching) return null
    const owner = props.owner
    if (owner !== undefined && owner !== organizationId) return <button type='button' className='text-sm text-ui-muted'
        onClick={() => void switchOrganization(owner)}>Open in {owner ? 'project workspace' : 'Personal workspace'}</button>
    return <Session key={organizationId + ':' + attempt} {...props} reconnectAttempt={attempt} retry={() => retry(n => n + 1)} />
}

function Session(props: ConsoleProps & { retry: () => void, reconnectAttempt: number }) {
    const { vm, running, retry, createStartedAt, hasConsoleReady, priorReadyCount, priorReconnectCount,
        verifyPwd, onTiming, reconnectAttempt } = props
    const { organizationId, loading, switching } = useWorkspace()
    const session = useVmConsoleSession(vm, undefined, !loading && !switching, organizationId,
        { provisioning: running && reconnectAttempt === 0, createStartedAt, hasConsoleReady, priorReadyCount, priorReconnectCount, verifyPwd, reconnectAttempt, onTiming })
    const log = session.boot.output.replace(/\r/g, '').trimEnd()
    return <section className='grid min-w-0 gap-2 text-xs text-ui-muted'>
        <div className='flex items-center justify-between'>
            <span role='status' className='flex items-center gap-2'>
                <span className={'size-2 rounded-full ' + (session.status === 'Connected' ? 'bg-ui-success' : 'bg-ui-muted')} />
                {session.status}
            </span>
            <button type='button' onClick={retry} title='Reconnect' aria-label='Reconnect' className='p-1'><RefreshCw size={15} /></button>
        </div>
        {(session.opening || running) && log && <pre ref={session.boot.panel} role='log' aria-label='Live boot log'
            className='max-h-24 overflow-auto whitespace-pre-wrap wrap-anywhere font-mono'>{log}</pre>}
        <div onPointerDown={event => event.currentTarget.querySelector('textarea')?.focus()}
            onKeyDown={event => event.stopPropagation()} ref={session.container} aria-label={vm + ' terminal'}
            hidden={!session.opening && !session.username}
            className='h-[min(55dvh,34rem)] min-w-0 overflow-hidden rounded-xl bg-ui-canvas p-2 text-ui-text' />
    </section>
}

export function SetupProgress({ lines, started }: { lines: string[], started: string }) {
    const [now, setNow] = useState(Date.now)
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000)
        return () => clearInterval(timer)
    }, [])
    const stage = completedStages(lines)
    const elapsed = Math.max(0, (now - Date.parse(started)) / 1000)
    // Initial stage timings from a cold Ubuntu starter. Adjust for the observed pace.
    const expected = [0, 5, 10, 130, 170, 200, 219, 225][stage]
    const pace = expected >= 100 ? Math.min(3, Math.max(0.5, (elapsed + 230) / (expected + 230))) : 1
    const warm = lines.includes('Syncing workspace files') || (elapsed < 20 && (stage < 3 || stage >= 6))
    const remaining = warm
        ? Math.max(1, Math.ceil((lines.includes('Syncing workspace files') ? 30 : 12) - elapsed))
        : Math.max(1, Math.ceil((230 * pace - elapsed) / 10) * 10)
    return <div className='grid min-w-0 gap-1 text-xs text-ui-muted'>
        <progress max={8} value={stage} aria-label='Project setup milestones'
            className='h-1 w-full overflow-hidden rounded-full accent-ui-success [&::-webkit-progress-bar]:bg-ui-border
                [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-ui-success' />
        <div className='flex items-start justify-between gap-2'>
            <div role='log' className='min-w-0 wrap-anywhere font-mono'>
                {(lines.length ? lines : ['Writing starter files']).slice(-3).map((line, i) =>
                    <div key={i} className='last:text-ui-text'>{line}</div>)}
            </div>
            <span className='shrink-0 tabular-nums'>{remaining <= 1 ? 'Estimating…'
                : remaining < 60 ? '~' + remaining + 's left' : '~' + Math.ceil(remaining / 60) + 'm left'}</span>
        </div>
    </div>
}

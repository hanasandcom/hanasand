import { useEffect, useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { useVmConsoleSession } from '@/components/vms/useVmConsoleSession'
import { completedStages } from '../workbench/projectProgress'

export function ProjectConsole({ vm, running }: { vm: string, running: boolean }) {
    const { organizationId, loading, switching } = useWorkspace()
    const session = useVmConsoleSession(vm, undefined, !loading && !switching, organizationId)
    const log = session.boot.output.replace(/\r/g, '').trimEnd()
    return <section className='grid min-w-0 gap-2 text-xs text-ui-muted'>
        <div className='flex items-center justify-between'>
            <span>{vm} · {session.status}</span>
            <button type='button' onClick={() => session.reconnect.current()}>Reconnect</button>
        </div>
        {(session.opening || running) && log && <pre ref={session.boot.panel} role='log' aria-label='Live boot log'
            className='max-h-24 overflow-auto whitespace-pre-wrap wrap-anywhere font-mono'>{log}</pre>}
        <div ref={session.container} aria-label={vm + ' terminal'}
            className='h-[min(45dvh,26rem)] min-w-0 overflow-hidden rounded-xl bg-ui-canvas p-2 text-ui-text' />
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
    const remaining = Math.max(1, Math.ceil((230 * pace - elapsed) / 10) * 10)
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

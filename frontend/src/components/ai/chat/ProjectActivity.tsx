import { ProjectConsole, SetupProgress } from './ProjectConsole'
import getVM from '@/utils/vms/fetch/getVM'
import { projectStages } from '../workbench/projectProgress'
import { useEffect, useRef, useState } from 'react'
import { CircleAlert, FolderCheck, SquareTerminal, X } from 'lucide-react'
import { ThinkingIndicator } from './ThinkingIndicator'
import type { ProjectStartupTiming } from '@/components/vms/consoleStartupTiming'
import { startupPathFromStages } from '@/components/vms/consoleStartupTiming'

export function ProjectActivity({ message, onStartupTiming }: { message: AIConversationMessage,
    onStartupTiming?: (messageId: string, timing: ProjectStartupTiming) => void }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [opened, setOpened] = useState(false)
    const running = message.metadata?.toolState === 'running'
    const autoOpened = useRef(false)
    const timedOut = message.error
        && message.content.match(/^Created .+ and started VM ([a-z][a-z0-9-]+), but the build is still in progress\./)
    const target = timedOut ? timedOut[1] : null
    const [owner, setOwner] = useState<string | undefined>()
    const [recovered, setRecovered] = useState<string | null>(null)
    useEffect(() => {
        const lookup = target || message.metadata?.projectVm
        if (typeof lookup !== 'string' || !/^[a-z][a-z0-9-]+$/.test(lookup)) return
        let active = true
        void getVM(lookup).then(rows => {
            if (active && rows?.[0]?.name === lookup) setOwner(rows[0].organization_id || '')
            if (active && rows?.[0]?.status?.toLowerCase() === 'running') setRecovered(target)
        })
        return () => { active = false }
    }, [target, message.metadata?.projectVm])
    const vm = message.metadata?.projectVm || recovered
    const failed = message.error && !recovered
    const name = message.metadata?.projectName
    const targetVm = typeof vm === 'string' && /^[a-z][a-z0-9-]+$/.test(vm) ? vm : null
    useEffect(() => {
        if (running && targetVm && message.metadata?.openTerminal === true && !autoOpened.current) {
            autoOpened.current = true
            setOpened(true)
        }
    }, [running, targetVm, message.metadata?.openTerminal])
    useEffect(() => {
        if (opened) dialog.current?.showModal()
    }, [opened])
    const lines = projectStages(message)
    const savedTiming = (message.metadata?.projectStartupTiming || {}) as ProjectStartupTiming
    const setupPath = startupPathFromStages(lines)
    const verifyPwd = typeof window !== 'undefined'
        && new URLSearchParams(window.location.search).get('measureConsoleStartup') === '1'
        && !savedTiming.pwdProbeSentAt
    useEffect(() => {
        if (setupPath !== 'unknown' && savedTiming.setupPath !== setupPath) {
            onStartupTiming?.(message.id, { setupPath })
        }
    }, [message.id, onStartupTiming, savedTiming.setupPath, setupPath])
    const elapsed = typeof message.metadata?.toolDurationMs === 'number' && Number.isFinite(message.metadata.toolDurationMs)
        ? message.metadata.toolDurationMs < 1000 ? `${Math.round(message.metadata.toolDurationMs)}ms`
            : `${(message.metadata.toolDurationMs / 1000).toFixed(1)}s` : null
    return <div className='grid min-w-0 gap-2'>
        <div className='flex min-w-0 items-center gap-2 text-sm text-ui-muted'>
            {running ? <div className='min-w-0 flex-1'>
                <ThinkingIndicator createdAt={message.createdAt}
                    activity={{ label: 'Setting up', name: String(name || 'project'), project: true, files: undefined }} />
            </div> : <>
                {failed ? <CircleAlert size={16} className='shrink-0 text-ui-danger' /> :
                    <span className='grid size-8 shrink-0 place-items-center rounded-xl bg-ui-success/10 text-ui-success'>
                        <FolderCheck size={17} />
                    </span>}
                <span className='min-w-0 wrap-anywhere font-medium text-ui-text'>
                    {failed ? message.content : String(name || vm || 'Project')}</span>
            </>}
            {!running && !failed && elapsed ? <span className='ml-auto shrink-0 text-xs tabular-nums text-ui-muted'>Ready in {elapsed}</span> : null}
            {targetVm && <button type='button' onClick={() => setOpened(!opened)} aria-expanded={opened}
                className='ml-auto inline-flex shrink-0 items-center gap-2 rounded-full border border-ui-border
                    bg-ui-canvas/60 px-3 py-1.5 text-xs hover:text-ui-text'>
                <SquareTerminal size={14} /> {opened ? 'Hide' : 'Terminal'}
            </button>}
        </div>
        {running && <SetupProgress lines={lines} started={message.createdAt} />}
        {savedTiming.consoleReadyAt && <div className='text-xs text-ui-muted'>
            Console ready in {formatDuration(savedTiming.createToConsoleReadyMs)}
            {savedTiming.setupPath && savedTiming.setupPath !== 'unknown' ? ` · ${savedTiming.setupPath} start` : ''}
            {savedTiming.reconnectCount ? ` · ${savedTiming.reconnectCount} reconnect${savedTiming.reconnectCount === 1 ? '' : 's'}` : ''}
            {typeof savedTiming.lastReconnectMs === 'number' ? ` (${formatDuration(savedTiming.lastReconnectMs)})` : ''}
            {savedTiming.pwdVerified ? ` · pwd verified in ${formatDuration(savedTiming.createToPwdMs)}`
                : savedTiming.pwdProbeSentAt ? ' · checking shell' : ''}
        </div>}
        {opened && targetVm && <dialog ref={dialog} onClose={() => setOpened(false)} aria-label='Project terminal'
            onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}
            className='fixed inset-0 m-auto max-h-[92dvh] w-[min(94vw,64rem)] rounded-2xl border border-ui-border
                bg-ui-panel p-0 text-ui-text shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm'>
            <div className='grid min-w-0 gap-3 p-3'>
                <header className='flex items-center gap-2 text-sm font-medium'>
                    <SquareTerminal size={17} /> {targetVm}
                    <button type='button' className='ml-auto rounded-full p-2 hover:bg-ui-raised' aria-label='Close terminal'
                        onClick={() => dialog.current?.close()}><X size={17} /></button>
                </header>
                {running && <SetupProgress lines={lines} started={message.createdAt} />}
                <ProjectConsole owner={owner} key={targetVm} vm={targetVm} running={running}
                    createStartedAt={message.createdAt} hasConsoleReady={Boolean(savedTiming.consoleReadyAt)}
                    priorReadyCount={savedTiming.readyCount} priorReconnectCount={savedTiming.reconnectCount}
                    verifyPwd={verifyPwd}
                    onTiming={timing => onStartupTiming?.(message.id, { ...timing,
                        ...(timing.setupPath ? {} : setupPath !== 'unknown' ? { setupPath } : {}) })} />
            </div>
        </dialog>}
    </div>
}

function formatDuration(value: unknown) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
    return value < 1000 ? `${Math.round(value)}ms` : `${(value / 1000).toFixed(1)}s`
}

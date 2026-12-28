import getVM from '@/utils/vms/fetch/getVM'
import { completedStages, projectStages } from '../workbench/projectProgress'
import { useEffect, useRef, useState } from 'react'
import { CircleAlert, FolderCheck, SquareTerminal, X } from 'lucide-react'
import { ThinkingIndicator } from './ThinkingIndicator'

export function ProjectActivity({ message }: { message: AIConversationMessage }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [opened, setOpened] = useState(false)
    const open = () => {
        setOpened(true)
        dialog.current?.showModal()
    }
    const running = message.metadata?.toolState === 'running'
    const wasRunning = useRef(running)
    const timedOut = message.error
        && message.content.match(/^Created .+ and started VM ([a-z][a-z0-9-]+), but the build is still in progress\./)
    const target = timedOut ? timedOut[1] : null
    const [recovered, setRecovered] = useState<string | null>(null)
    useEffect(() => {
        if (!target) return
        let active = true
        void getVM(target).then(rows => {
            if (active && rows?.[0]?.status?.toLowerCase() === 'running') setRecovered(target)
        })
        return () => { active = false }
    }, [target])
    const vm = message.metadata?.projectVm || recovered
    const failed = message.error && !recovered
    const name = message.metadata?.projectName
    const url = typeof vm === 'string' && /^[a-z][a-z0-9-]+$/.test(vm) ? '/vms/' + vm + '/console' : null
    useEffect(() => {
        if (wasRunning.current && url && message.metadata?.openTerminal === true) open()
        wasRunning.current = running
    }, [running, url, message.metadata?.openTerminal])
    const lines = projectStages(message)
    if (running) return <div className='grid min-w-0 gap-2'>
        <ThinkingIndicator createdAt={message.createdAt}
            activity={{ label: 'Creating project', name: typeof name === 'string' ? name : undefined, project: true, files: undefined }} />
        <progress max={8} value={completedStages(lines)} aria-label='Project setup milestones'
            className='h-1 w-full overflow-hidden rounded-full accent-ui-success [&::-webkit-progress-bar]:bg-ui-border
                [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-ui-success' />
        <details className='text-xs text-ui-muted'>
            <summary className='cursor-pointer wrap-anywhere' aria-live='polite'>{lines.at(-1) || 'Writing starter files'}</summary>
            <ol className='mt-2 max-h-32 overflow-auto font-mono'>
                {lines.map((line, index) => <li key={index}>{line}</li>)}
            </ol>
        </details>
    </div>
    return <div className='flex items-center gap-2 text-sm text-ui-muted'>
        {failed ? <CircleAlert size={16} className='shrink-0 text-ui-danger' /> : <FolderCheck size={16} />}
        <span className='wrap-anywhere'>{failed ? message.content : String(name || vm || 'Project') + ' ready'}</span>
        {url && <>
            <button type='button' onClick={open}
                className='inline-flex items-center gap-1 rounded-full bg-ui-raised px-3 py-1 text-xs hover:text-ui-text'>
                <SquareTerminal size={14} /> Terminal
            </button>
            <dialog ref={dialog} onClose={() => setOpened(false)}
                className='m-auto h-[80dvh] w-[92vw] rounded-2xl bg-ui-panel text-ui-text backdrop:bg-black/60'>
                <div className='flex items-center justify-between px-4 py-2'>
                    <a href={url}>{String(vm)}</a>
                    <button type='button' aria-label='Close terminal' onClick={() => dialog.current?.close()}><X size={18} /></button>
                </div>
                {opened && <iframe title='Project terminal' src={url} className='h-[calc(100%-40px)] w-full' />}
            </dialog>
        </>}
    </div>
}

import { ProjectConsole, SetupProgress } from './ProjectConsole'
import getVM from '@/utils/vms/fetch/getVM'
import { projectStages } from '../workbench/projectProgress'
import { useEffect, useRef, useState } from 'react'
import { CircleAlert, FolderCheck, SquareTerminal } from 'lucide-react'
import { ThinkingIndicator } from './ThinkingIndicator'

export function ProjectActivity({ message }: { message: AIConversationMessage }) {
    const [opened, setOpened] = useState(false)
    const running = message.metadata?.toolState === 'running'
    const autoOpened = useRef(false)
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
    const targetVm = typeof vm === 'string' && /^[a-z][a-z0-9-]+$/.test(vm) ? vm : null
    useEffect(() => {
        if (running && targetVm && message.metadata?.openTerminal === true && !autoOpened.current) {
            autoOpened.current = true
            setOpened(true)
        }
    }, [running, targetVm, message.metadata?.openTerminal])
    const lines = projectStages(message)
    return <div className='grid min-w-0 gap-2'>
        <div className='flex min-w-0 items-center gap-2 text-sm text-ui-muted'>
            {running ? <div className='min-w-0 flex-1'>
                <ThinkingIndicator createdAt={message.createdAt}
                    activity={{ label: 'Setting up', name: String(name || 'project'), project: true, files: undefined }} />
            </div> : <>
                {failed ? <CircleAlert size={16} className='shrink-0 text-ui-danger' /> : <FolderCheck size={16} />}
                <span className='wrap-anywhere'>{failed ? message.content : String(name || vm || 'Project')}</span>
            </>}
            {targetVm && <button type='button' onClick={() => setOpened(!opened)} aria-expanded={opened}
                className='inline-flex items-center gap-1 rounded-full bg-ui-raised px-3 py-1 text-xs hover:text-ui-text'>
                <SquareTerminal size={14} /> {opened ? 'Hide' : 'Terminal'}
            </button>}
        </div>
        {running && <SetupProgress lines={lines} started={message.createdAt} />}
        {opened && targetVm && <ProjectConsole personal={Boolean(target)} key={targetVm} vm={targetVm} running={running} />}
    </div>
}

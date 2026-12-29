import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { getCookie } from 'hanasand/cookies'
import { getShare } from '@/utils/share/get'
import useTerminal from '@/hooks/useTerminal'
import TerminalViewer from '@/components/share/terminalViewer'
import type { TerminalTarget } from './terminalInventory'

export default function WorkspaceShareShell({ target, close }: { target: TerminalTarget, close: () => void }) {
    const [share, setShare] = useState(target.share || null)
    const [error, setError] = useState(false)
    const terminal = useTerminal({ share, active: Boolean(share) })
    useEffect(() => {
        if (share) return
        let active = true
        void getShare({ id: target.id, token: getCookie('access_token') || undefined, userId: getCookie('id') || undefined })
            .then(value => {
                if (!active) return
                if (typeof value === 'string' || !value.alias) setError(true)
                else setShare(value)
            }).catch(() => { if (active) setError(true) })
        return () => { active = false }
    }, [target.id, share])
    return <div className='rounded-lg border border-ui-border bg-ui-panel p-2'>
        <div className='mb-1 flex items-center justify-between gap-2 text-xs'>
            <span className='truncate'>{target.name}</span>
            <button type='button' aria-label='Close terminal' onClick={close} className='p-1'><X size={15} /></button>
        </div>
        {share ? <div className='h-64'><TerminalViewer open share={share} chunks={terminal.chunks} status={terminal.status}
            sendInput={terminal.sendInput} sendResize={terminal.sendResize} /></div> : error ? 'Terminal unavailable.' : 'Connecting…'}
    </div>
}

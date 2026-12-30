import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { useWorkbenchConnection } from '../../src/components/ai/workbench/useWorkbenchConnection'
import type { WorkbenchState } from '../../src/components/ai/workbench/useWorkbenchState'
import { ModelAvailabilityNotice } from '../../src/components/ai/chat/ModelAvailabilityNotice'

const refs = {
    socketRef: { current: null }, shouldReconnectRef: { current: false }, reconnectTimerRef: { current: null },
    handleSocketMessageRef: { current: () => {} }, setIsSessionRecoveryPending: () => {},
}
function Fixture() {
    const [session, select] = useState('checking')
    const [connected, setIsConnected] = useState(false)
    const [notice, setStatusNotice] = useState('')
    useWorkbenchConnection({
        ...refs, workspaceLoaded: session !== 'checking', isAuthenticated: session !== 'guest', setIsConnected, setStatusNotice,
    } as unknown as WorkbenchState)
    return <>
        <button onClick={() => select('guest')}>Guest</button>
        <button onClick={() => select('account')}>Account</button>
        {notice}
        {connected ? <p>Connected</p> : <ModelAvailabilityNotice reconnecting />}
    </>
}
createRoot(document.getElementById('root')!).render(<Fixture />)

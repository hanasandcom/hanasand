import React from 'react'
import { createRoot } from 'react-dom/client'
import VmDeletionToggle from '../../src/components/profile/vmDeletionToggle'
import { RestartLog, VmReadyToast } from '../../src/components/vms/consoleOverlays'
import { useVmConsoleBootLog } from '../../src/components/vms/useVmConsoleBootLog'

function Fixture() {
    const boot = useVmConsoleBootLog()
    const [starting, setStarting] = React.useState(true)
    React.useEffect(() => {
        if (!starting) return
        const timer = setTimeout(() => boot.setOutput('starting\n'.repeat(300) + 'finished'), 400)
        return () => clearTimeout(timer)
    }, [starting, boot.setOutput])
    return <>
        <button onClick={() => boot.setExpanded(true)}>Show log</button>
        <VmReadyToast message='VM ready' />
        <VmDeletionToggle count={15} visible={false} toggle={() => {}} />
        <button onClick={() => setStarting(false)}>Connected</button>
        <div style={{ display: 'flex', flexDirection: 'column', height: 250 }}>
            <RestartLog boot={boot} starting={starting} />
        </div>
    </>
}
createRoot(document.getElementById('root')!).render(<Fixture />)

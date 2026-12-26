import React from 'react'
import { createRoot } from 'react-dom/client'
import { RestartOverlay, VmReadyToast } from '../../src/components/vms/consoleOverlays'
import { useVmConsoleBootLog } from '../../src/components/vms/useVmConsoleBootLog'

function Fixture() {
    const boot = useVmConsoleBootLog()
    React.useEffect(() => {
        if (!boot.expanded) return
        const timer = setTimeout(() => boot.setOutput('starting\n'.repeat(300) + 'finished'), 400)
        return () => clearTimeout(timer)
    }, [boot.expanded, boot.setOutput])
    return <>
        <button onClick={() => boot.setExpanded(true)}>Show log</button>
        <VmReadyToast message='VM ready' />
        {boot.expanded && <RestartOverlay boot={boot} />}
    </>
}
createRoot(document.getElementById('root')!).render(<Fixture />)

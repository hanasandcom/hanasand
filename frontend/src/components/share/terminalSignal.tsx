import { Wifi, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'

export default function TerminalSignal({ connected, status }: { connected: boolean, status: string }) {
    const [recent, setRecent] = useState(connected)
    useEffect(() => {
        if (connected) {
            setRecent(true)
            return
        }
        const timer = setTimeout(() => setRecent(false), 3000)
        return () => clearTimeout(timer)
    }, [connected])

    const recovering = recent && /connecting|retrying|opening|preparing|waiting|starting/i.test(status)
    if (connected || recovering) return <Wifi role='img' aria-label='Terminal connected' className='size-3.5 shrink-0 text-ui-success' />
    return <span role='status' className='flex min-w-0 items-center gap-2'>
        <WifiOff className='size-3.5 shrink-0' />{status}
    </span>
}

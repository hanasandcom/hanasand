import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'

export function ModelAvailabilityNotice({ reconnecting = false }: { reconnecting?: boolean }) {
    const [slow, setSlow] = useState(false)
    useEffect(() => {
        if (!reconnecting) { setSlow(false); return }
        const timer = window.setTimeout(() => setSlow(true), 12000)
        return () => window.clearTimeout(timer)
    }, [reconnecting])
    if (slow && reconnecting) return (
        <p id='ai-composer-blocked-reason' role='status' className='mb-2 px-3 text-xs text-ui-muted'>
            {navigator.onLine ? 'Connecting to chat… Retrying automatically.' : 'Offline. Chat will reconnect when you’re back online.'}
        </p>
    )
    return (
        <div
            id={reconnecting ? 'ai-composer-blocked-reason' : 'ai-model-availability'}
            role='status'
            className='mb-2 flex items-start gap-3 rounded-2xl border border-ui-border/70 bg-ui-panel/70 px-3.5 py-3 text-sm text-ui-muted'
        >
            <span className='mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ui-raised text-ui-text'>
                <LoaderCircle aria-hidden='true' className='h-4 w-4 animate-spin motion-reduce:animate-none' />
            </span>
            <span className='min-w-0 pt-0.5'>
                <span className='block font-medium text-ui-text'>
                    {reconnecting ? 'Reconnecting…' : 'Restarting...'}
                </span>
                {!reconnecting && <span className='mt-0.5 block text-xs leading-5'>
                    Usually ready in a few seconds.
                </span>}
            </span>
        </div>
    )
}

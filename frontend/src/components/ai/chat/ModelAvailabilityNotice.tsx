import { useEffect, useState } from 'react'
import { LoaderCircle, Sparkles } from 'lucide-react'

export function ModelAvailabilityNotice({ availability }: { availability: AIModelAvailability }) {
    const [startupElapsed, setStartupElapsed] = useState(false)
    useEffect(() => {
        if (availability.state !== 'starting') { setStartupElapsed(false); return }
        const since = Date.parse(availability.since)
        const elapsed = Number.isFinite(since) ? Date.now() - since : 0
        const timer = setTimeout(() => setStartupElapsed(true), Math.max(0, 90_000 - elapsed))
        return () => clearTimeout(timer)
    }, [availability.since, availability.state])
    const takingLonger = availability.state === 'unavailable' || startupElapsed
    return (
        <div
            id='ai-model-availability'
            role='status'
            className='mb-2 flex items-start gap-3 rounded-2xl border border-ui-border/70 bg-ui-panel/70 px-3.5 py-3 text-sm text-ui-muted'
        >
            <span className='mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ui-raised text-ui-text'>
                {availability.state === 'starting' && !startupElapsed
                    ? <LoaderCircle aria-hidden='true' className='h-4 w-4 animate-spin' />
                    : <Sparkles aria-hidden='true' className='h-4 w-4' />}
            </span>
            <span className='min-w-0 pt-0.5'>
                <span className='block font-medium text-ui-text'>
                    {takingLonger ? 'The model is taking longer than usual' : 'Warming up your AI'}
                </span>
                <span className='mt-0.5 block text-xs leading-5'>
                    {takingLonger
                        ? 'We’re reconnecting now. Your draft stays here.'
                        : 'Usually ready in about a minute. Your draft stays here.'}
                </span>
            </span>
        </div>
    )
}

import { ThinkingIndicator } from './ThinkingIndicator'
import { ModelAvailabilityNotice } from './ModelAvailabilityNotice'

export function ComposerStatus({ blockedReason, reconnecting, availability }: {
    blockedReason: string | null
    reconnecting?: boolean
    availability?: AIModelAvailability | null
}) {
    if (availability?.state === 'starting' || availability?.state === 'unavailable') {
        return <ModelAvailabilityNotice />
    }
    if (reconnecting) return <ModelAvailabilityNotice reconnecting />
    if (!blockedReason) return null
    return (
        <p id='ai-composer-blocked-reason' className='mb-2 px-3 text-xs text-ui-muted'>
            {blockedReason === 'Thinking' ? <ThinkingIndicator /> : blockedReason}
        </p>
    )
}

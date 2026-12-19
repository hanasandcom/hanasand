import { ThinkingIndicator } from './ThinkingIndicator'
import { ModelAvailabilityNotice } from './ModelAvailabilityNotice'

export function ComposerStatus({ blockedReason, availability }: {
    blockedReason: string | null
    availability?: AIModelAvailability | null
}) {
    if (availability?.state === 'starting' || availability?.state === 'unavailable') {
        return <ModelAvailabilityNotice availability={availability} />
    }
    if (!blockedReason) return null
    return (
        <p id='ai-composer-blocked-reason' className='mb-2 px-3 text-xs text-ui-muted'>
            {blockedReason === 'Thinking' ? <ThinkingIndicator /> : blockedReason}
        </p>
    )
}

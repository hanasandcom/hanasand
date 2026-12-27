'use client'

import { useState } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'

const buttonClassName = [
    'grid size-7 shrink-0 place-items-center rounded-md text-ui-muted',
    'hover:bg-ui-raised hover:text-ui-primary focus-visible:outline-ui-primary disabled:opacity-50',
].join(' ')

export default function RotateServiceAccountKeyButton({ name, onRotate }: { name: string, onRotate: () => Promise<void> }) {
    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')

    return <>
        <button
            type='button'
            aria-label={`Rotate token ${name}`}
            title='Replace this token now; the current value will stop working'
            disabled={pending}
            onClick={async () => {
                setPending(true)
                setError('')
                try { await onRotate() }
                catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to rotate this token.') }
                finally { setPending(false) }
            }}
            className={buttonClassName}
        >
            <RefreshCw className={`h-3.5 w-3.5 ${pending ? 'animate-spin' : ''}`} aria-hidden='true' />
        </button>
        {error && <span role='alert' className='flex items-start gap-1.5 text-xs text-ui-danger'>
            <AlertCircle className='mt-0.5 h-3.5 w-3.5 shrink-0' aria-hidden='true' />{error}
        </span>}
    </>
}

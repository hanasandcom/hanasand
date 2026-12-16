'use client'

import { useEffect, useRef, useState } from 'react'
import { getDevicePublicJwk, waitForDeviceProofController } from '@/utils/auth/deviceProof'
import { safeRedirectPath } from '@/utils/auth/safeRedirectPath'

export default function IdentityCallbackClient({ code, verifier, path }: { code: string, verifier: string, path: string }) {
    const [error, setError] = useState('')
    const exchangeStarted = useRef(false)

    useEffect(() => {
        if (exchangeStarted.current) return
        exchangeStarted.current = true
        async function complete() {
            if (!/^[A-Za-z0-9_-]{43}$/.test(code) || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) {
                setError('The Identity sign-in link is invalid or expired. Return to the login page and try again.')
                return
            }
            try {
                const publicJwk = await getDevicePublicJwk()
                // The service worker must control the callback before the
                // exchange so it can persist the returned token hash before
                // the protected destination is requested.
                await waitForDeviceProofController()
                const response = await fetch('/api/auth/sso/local-exchange', {
                    method: 'POST',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code, verifier, publicJwk }),
                    signal: AbortSignal.timeout(15_000),
                })
                const result = await response.json().catch(() => null)
                if (!response.ok) throw new Error(result?.error || 'Identity sign-in could not be completed.')
                window.location.replace(safeRedirectPath(path))
            } catch (cause) {
                setError(cause instanceof Error ? cause.message : 'Identity sign-in could not be completed.')
            }
        }
        void complete()
    }, [code, path, verifier])

    return (
        <main className='grid min-h-app-viewport place-items-center bg-ui-canvas px-5 text-ui-text'>
            <section className='w-full max-w-md rounded-2xl border border-ui-border bg-ui-panel p-6 text-center'>
                <h1 className='text-lg font-semibold'>{error ? 'Sign-in could not be completed' : 'Completing sign-in…'}</h1>
                <p className='mt-2 text-sm text-ui-muted'>{error || 'Connecting your Identity session to this local development server.'}</p>
                {error ? <a className='mt-4 inline-flex text-sm font-medium text-ui-primary underline' href={`/login?path=${encodeURIComponent(safeRedirectPath(path))}`}>Return to sign in</a> : null}
            </section>
        </main>
    )
}

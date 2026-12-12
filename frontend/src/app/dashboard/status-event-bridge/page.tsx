'use client'

import { useEffect } from 'react'
import { createDeviceProof } from '@/utils/auth/deviceProof'

const statusOrigin = 'https://status.hanasand.com'

function cookie(name: string) {
    const value = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1)
    if (!value) return ''
    try { return decodeURIComponent(value) } catch { return value }
}

export default function StatusEventBridgePage() {
    useEffect(() => {
        async function onMessage(event: MessageEvent) {
            if (event.origin !== statusOrigin || event.source !== window.parent || event.data?.type !== 'status-event-proof-request') return
            const nonce = typeof event.data.nonce === 'string' ? event.data.nonce : ''
            if (!nonce || nonce.length > 100) return
            try {
                const token = cookie('access_token')
                const id = cookie('id')
                if (!token || !id) throw new Error('Sign in required.')
                const url = `https://identity.hanasand.com/api/auth/token/${encodeURIComponent(id)}`
                const { proof } = await createDeviceProof(token, 'GET', url)
                window.parent.postMessage({ type: 'status-event-proof-response', nonce, proof, url, method: 'GET' }, statusOrigin)
            } catch {
                window.parent.postMessage({ type: 'status-event-proof-response', nonce, error: 'Sign in to Hanasand to view event details.' }, statusOrigin)
            }
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
    }, [])

    return <main aria-live='polite' style={{ padding: 8, color: '#999', background: '#070707', font: '12px system-ui' }}>Secure status access</main>
}

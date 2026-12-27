'use client'

import { useEffect, useState } from 'react'
import { ensureDeviceProof } from '@/utils/auth/deviceProof'
import { getCookie } from '@/utils/cookies/cookies'

export default function GitSessionPage() {
    const [message, setMessage] = useState('Opening Git…')
    useEffect(() => {
        let cancelled = false
        async function connect() {
            const path = window.location.hash.slice(1) || '/'
            let ticket = ''
            if (getCookie('access_token')) {
                await ensureDeviceProof()
                if (cancelled) return
                const response = await fetch('/_git_ticket', { method: 'POST', cache: 'no-store' })
                if (response.ok) ticket = (await response.json()).ticket
                else if (response.status === 403) {
                    setMessage('Enable Git in Hanasand AI to open this repository.')
                    return
                } else if (response.status !== 401) throw new Error()
            }
            if (cancelled) return
            if (!ticket && path === '/user/login') {
                window.location.replace('https://identity.hanasand.com/login?returnTo=https%3A%2F%2Fgit.hanasand.com%2Fuser%2Flogin')
                return
            }
            const form = document.createElement('form')
            form.method = 'POST'
            form.action = 'https://git.hanasand.com/_git_exchange'
            for (const [name, value] of Object.entries({ ticket, path })) {
                const input = document.createElement('input')
                input.type = 'hidden'
                input.name = name
                input.value = name === 'path' && value === '/user/login' ? '/' : value
                form.append(input)
            }
            document.body.append(form)
            form.submit()
        }
        void connect().catch(() => setMessage('Unable to verify your Hanasand session. Reload to retry.'))
        return () => { cancelled = true }
    }, [])
    return <main className='p-8' aria-live='polite'>{message}</main>
}

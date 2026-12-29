import { useEffect, useState } from 'react'
import { investigationDomain } from '@/components/ti/investigation'

export function sandboxDraft(search: string) {
    const params = new URLSearchParams(search)
    const domain = investigationDomain(params.get('domain'))
    return domain && !params.has('embed') ? `https://${domain}` : ''
}

export function useSandboxTarget() {
    const [target, setTarget] = useState('')
    const [formReady, setFormReady] = useState(false)
    useEffect(() => {
        setTarget(sandboxDraft(window.location.search))
        setFormReady(true)
    }, [])
    return { target, setTarget, formReady }
}

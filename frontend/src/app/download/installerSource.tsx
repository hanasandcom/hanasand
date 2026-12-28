'use client'

import { useState } from 'react'

export default function InstallerSource({ windows }: { windows: boolean }) {
    const [source, setSource] = useState('')
    const [failed, setFailed] = useState(false)
    const path = windows ? '/install.ps1' : '/install.sh'

    async function load() {
        if (source) return
        setFailed(false)
        try {
            const response = await fetch(path, { redirect: 'error' })
            if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error()
            const text = await response.text()
            if (!text.trim()) throw new Error()
            setSource(text)
        } catch {
            setFailed(true)
        }
    }

    return (
        <details className='mt-4 text-sm' onToggle={event => { if (event.currentTarget.open) void load() }}>
            <summary className='cursor-pointer text-ui-muted hover:text-ui-text'>View installer source</summary>
            {source
                ? <pre tabIndex={0} className='mt-3 max-h-80 overflow-auto rounded-lg border border-ui-border bg-ui-canvas p-4 text-xs leading-5'>{source}</pre>
                : <p role='status' className='mt-2'>{failed ? 'Couldn’t load the script. Reopen to retry.' : 'Loading…'}</p>}
        </details>
    )
}

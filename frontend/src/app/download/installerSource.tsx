'use client'

import DetailCard from './detailCard'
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
        <DetailCard kind='source' label='View installer source' onToggle={event => { if (event.currentTarget.open) void load() }}>
            {source
                ? <pre tabIndex={0} className='max-h-80 overflow-auto rounded-lg border border-ui-border bg-ui-canvas p-4 text-xs leading-5'>{source}</pre>
                : <p role='status' className='mt-2'>{failed ? 'Couldn’t load the script. Reopen to retry.' : 'Loading…'}</p>}
        </DetailCard>
    )
}

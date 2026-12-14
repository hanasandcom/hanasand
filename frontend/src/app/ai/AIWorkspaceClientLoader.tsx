'use client'

import { useEffect, useState } from 'react'
import type { ComponentType } from 'react'
import type { AIWorkbenchInitialData } from '@/components/ai/workbench/initialData'

function LoadingWorkspace() {
    return (
        <div className='flex h-full min-h-0 items-center justify-center bg-ui-canvas text-sm text-ui-muted'>
            <p role='status'>Loading Hanasand GPT…</p>
        </div>
    )
}

export default function AIWorkspaceClientLoader(props: AIWorkbenchInitialData & {
    mode: 'workspace'
}) {
    const [PageClient, setPageClient] = useState<ComponentType<typeof props> | null>(null)
    const [loadFailed, setLoadFailed] = useState(false)
    useEffect(() => {
        let active = true
        void import('./pageClient').then(module => {
            if (active) setPageClient(() => module.default)
        }).catch(() => {
            if (active) setLoadFailed(true)
        })
        return () => { active = false }
    }, [])

    if (PageClient) return <PageClient {...props} />
    if (!loadFailed) return <LoadingWorkspace />
    return (
        <div className='flex h-full min-h-0 flex-col items-center justify-center gap-3 bg-ui-canvas text-sm text-ui-muted'>
            <p role='alert'>Hanasand GPT could not finish loading.</p>
            <button
                type='button'
                onClick={() => window.location.reload()}
                className='rounded-lg border border-ui-border px-4 py-2 text-ui-text hover:bg-ui-raised'
            >
                Try again
            </button>
        </div>
    )
}

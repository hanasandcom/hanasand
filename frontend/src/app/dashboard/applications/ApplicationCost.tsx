'use client'

import { Wallet } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { accountCost } from './costModel'

export default function ApplicationCost({target, personal}: {target: string, personal: boolean}) {
    const ws = useWorkspace()
    const [expanded, expand] = useState(false)
    if (!target || !personal || ws.loading || ws.switching || ws.unavailable || ws.serviceAccount ||
        ws.organizationId || ws.organizationName) return null
    const preview = target === '@preview'
    return <details className='col-span-full min-w-0 text-sm text-ui-muted' onToggle={event => expand(event.currentTarget.open)}>
        <summary className='cursor-pointer py-2 hover:text-ui-text'>
            <Wallet size={16} aria-hidden className='mx-1 inline'/>
            {preview ? 'New preview · Uses one VM slot until removed' : 'Existing VM · No extra VM slot for this app'}
            <span className='ml-2 underline'>Account costs</span>
        </summary>
        {expanded && <Account key={target} preview={preview}/>}
    </details>
}

function Account({preview}: {preview: boolean}) {
    const [cost, setCost] = useState<ReturnType<typeof accountCost>>()
    useEffect(() => {
        const controller = new AbortController()
        const signal = controller.signal
        async function load() {
            try {
                const response = await fetch('/api/billing/status', {cache: 'no-store', signal})
                const data = response.ok ? await response.json() : null
                if (!signal.aborted) setCost(accountCost(data, preview))
            } catch {
                if (!signal.aborted) setCost(accountCost(null, preview))
            }
        }
        void load()
        return () => controller.abort()
    }, [preview])
    return <div className='space-y-1 pb-2 pl-5'>
        <div role='status'>
            {cost ? <>
                <p className='font-medium text-ui-text'>{cost.recurring}</p>
                <p>{cost.capacity}</p>
            </> : 'Checking your account…'}
        </div>
        <Link className='inline-block py-2 underline' href='/subscription'>View usage and billing</Link>
    </div>
}

'use client'

import { useState } from 'react'
import Link from 'next/link'
import { GitCompare, KeyRound, SquareTerminal } from 'lucide-react'
import { getCookie } from 'hanasand/cookies'
import { getShare } from '@/utils/share/get'
import { previewEndpoint } from '@/utils/toolHandoffs'
import { getRepositoryGitStatus } from '@/components/ai/github'
import type { Services } from './data'

type Source = Services['sources'][number]

export default function CheckSource({source}: {source: Source}) {
    const [checking, setChecking] = useState(false)
    const [status, setStatus] = useState<AIGitStatus|null>(null)
    const [alias, setAlias] = useState('')
    const [error, setError] = useState('')
    async function check() {
        setChecking(true)
        setError('')
        setStatus(null)
        setAlias('')
        const id = source.repositoryId
        try {
            const [git, share] = await Promise.allSettled([
                getRepositoryGitStatus(id,id),
                getShare({id, token:getCookie('access_token') || undefined, userId:getCookie('id') || undefined}),
            ])
            if (share.status === 'fulfilled' && typeof share.value !== 'string' && previewEndpoint(share.value.alias))
                setAlias(share.value.alias)
            if (git.status !== 'fulfilled' || !Array.isArray(git.value?.files)) throw Error()
            setStatus(git.value)
        } catch { setError('Git status unavailable. Check the branch in the editor.') }
        finally { setChecking(false) }
    }
    return <div className='grid min-w-0 gap-3 text-xs col-span-full min-w-0'>
        <div className='flex flex-wrap items-center gap-3'>
            <span className='wrap-anywhere font-mono'>{source.branch}</span>
            <button type='button' className='inline-flex items-center gap-1 text-ui-text' onClick={check} disabled={checking}>
                <GitCompare size={14}/>{checking ? 'Checking…' : 'Check changes'}
            </button>
            <Link href={'/s/'+encodeURIComponent(source.repositoryId)} className='inline-flex items-center gap-1'>
                <SquareTerminal size={14}/>Editor
            </Link>
            {source.deployable && !source.gitlab && <Link className='inline-flex items-center gap-1' href='/repositories#credentials'>
                <KeyRound size={14}/>Credentials
            </Link>}
        </div>
        {error && <p role='status'>{error}</p>}
        {status && <div className='grid gap-1' role='status'>
            <p>{status.branchSummary} · {status.files.length} changed files</p>
            <ul className='max-h-32 overflow-auto font-mono'>
                {status.files.map(file=><li className='wrap-anywhere' key={file.path}>{file.index}{file.workingTree} {file.path}</li>)}
            </ul>
            {!!status.files.length && <p>Commit and push changes in the editor to include them in the launch.</p>}
        </div>}
        {alias && <div className='flex flex-wrap gap-3'>
            <a href={previewEndpoint(alias)} target='_blank' rel='noopener noreferrer'>Workspace preview ↗</a>
            <Link href={'/test?preview='+encodeURIComponent(alias)}>Check endpoint ↗</Link>
        </div>}
        {source.patch && <details data-private>
            <summary className='cursor-pointer'>Latest proposal in the selected chat · {new Date(source.patch.time).toLocaleString('en-GB',{timeZone:'UTC'})} UTC</summary>
            <pre className='mt-2 max-h-60 overflow-auto rounded-lg bg-ui-canvas p-3'>
                {source.patch.code.split('\n').map((line,index)=><span className={'block '+(
                    line.startsWith('+') ? 'text-ui-success' : line.startsWith('-') ? 'text-ui-danger' : ''
                )} key={index}>{line || ' '}</span>)}
            </pre>
            <p>{source.patch.truncated && 'Preview truncated. '}Review the proposal in chat. Only pushed code deploys.</p>
        </details>}
    </div>
}

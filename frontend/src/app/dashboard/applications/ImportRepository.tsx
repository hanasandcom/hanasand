'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { getCookie } from 'hanasand/cookies'
import { GitBranch, PanelsTopLeft, Server, ExternalLink } from 'lucide-react'
import { importGitHubRepository, persistGitHubRepository } from '@/components/ai/github'
import { createConversation, toConversationPayload } from '@/components/ai/workbench/conversationModel'
import { withRepositorySync } from '@/components/ai/workbench/repositoryModel'
import { aiClientRequest } from '@/utils/ai/client'
import { canDeploySource } from '@/utils/ai/deploymentSource'
import { importRepositoryToShare } from '@/utils/ai/importRepositoryToShare'
import { githubRoot } from './links'
import { connectedSource, launchSettings, starters, type KnownSource } from './starters'

export default function ImportRepository({known}: {known: KnownSource[]}) {
    const router = useRouter()
    const [pending, setPending] = useState(false)
    const [message, report] = useState('')
    async function connect(input: string) {
        const root = githubRoot(input)
        if (!root) return report('Enter a public GitHub repository such as owner/project.')
        const existing = connectedSource(known, root)
        if (existing.action==='review') return report('Already connected. Review the available workspaces below.')
        if (existing.action==='select') {
            report('Connected. Review deployment settings below.')
            router.replace(launchSettings(existing.id))
            return
        }
        setPending(true)
        report('Checking repository…')
        let syncing: AIImportedRepo | undefined
        try {
            const repo = await importGitHubRepository('https://github.com/' + root)
            if (!canDeploySource(repo) || repo.fullName.toLowerCase() !== root.toLowerCase()) {
                return report('Check the repository address and default branch.')
            }
            syncing = withRepositorySync(repo, {status:'syncing', source:'import', message:'Preparing application files.'})
            await persistGitHubRepository(syncing)
            report('Copying files into your workspace…')
            await importRepositoryToShare({repo, token:getCookie('access_token'), userId:getCookie('id')})
            await persistGitHubRepository(withRepositorySync(syncing, {status:'ready', source:'import', message:'Application files ready.'}))
            syncing = undefined
            const chat = toConversationPayload({
                ...createConversation(), title: 'Deploy ' + repo.fullName, workspaceId: repo.id, workspaceKind: 'repo',
                shareIds: [repo.id], workspaceMeta: {repositoryId:repo.id, repositoryName:repo.fullName,
                    repositoryBranch:repo.branch, repositorySourceUrl:repo.sourceUrl},
            })
            const response = await aiClientRequest('/ai/conversations', {method:'POST', body:JSON.stringify(chat)})
            if (!response.ok) return report('Files imported. Open Hanasand AI to attach the repository to a workspace.')
            report('Connected. Loading deployment settings…')
            router.replace(launchSettings(chat.id!))
        } catch {
            if (syncing) await persistGitHubRepository(withRepositorySync(syncing, {
                status:'error', source:'import', message:'Import interrupted. Check your workspace before retrying.',
            })).catch(()=>undefined)
            report('Import unavailable. Check your workspace in Hanasand AI before retrying. Private repositories require sign-in there.')
        } finally { setPending(false) }
    }
    return <form className='mt-4 grid min-w-0 grid-cols-1 gap-2' onSubmit={event=>{
        event.preventDefault()
        if (!pending) void connect(String(new FormData(event.currentTarget).get('repository')))
    }}>
        <label htmlFor='repository' className='font-semibold'>Public GitHub repository</label>
        <div className='flex flex-wrap gap-2'>
            <input className='min-w-0 flex-1 basis-52 rounded-lg border border-ui-border bg-ui-panel px-3 py-2'
                id='repository' name='repository'
                required disabled={pending} placeholder='https://github.com/owner/project'/>
            <button className='flex items-center gap-2 rounded-lg bg-ui-text px-4 py-2 text-ui-canvas' disabled={pending}>
                <GitBranch size={16}/> Connect repository</button>
        </div>
        <p className='text-xs leading-5 text-ui-muted'>
            Copies the default branch into a new personal workspace. Review the source before deploying.</p>
        <h3 className='mt-3 font-semibold'>Start with a Docker example</h3>
        <p className='text-xs text-ui-muted'>Connect a public example, then review deployment settings before launching.</p>
        <div className='grid gap-2 sm:grid-cols-2'>
            {starters.map(({kind,name,repo,detail})=>{
                const Icon = kind==='site' ? PanelsTopLeft : Server
                const existing = connectedSource(known,repo)
                return <div key={repo} className='grid content-start gap-2 rounded-lg border border-ui-border p-3'>
                    <h4 className='flex items-center gap-2 font-medium'><Icon size={17} aria-hidden/>{name}</h4>
                    <p className='text-xs text-ui-muted'>{detail}</p>
                    <a href={'https://github.com/'+repo} target='_blank' rel='noopener noreferrer'
                        className='inline-flex items-center gap-1 text-xs underline'>{repo}<ExternalLink size={12} aria-hidden/></a>
                    <button type='button' disabled={pending} onClick={()=>void connect(repo)}
                        className='justify-self-start rounded-lg border border-ui-border px-3 py-2 font-medium disabled:opacity-60'>
                        {existing.action==='connect' ? 'Connect' : 'Review'} {name}
                    </button>
                </div>
            })}
        </div>
        {message && <p role='status'>{message}</p>}
    </form>
}

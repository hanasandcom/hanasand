'use client'

import { ArrowRight, GitBranch, LoaderCircle } from 'lucide-react'
import { useGitPluginController } from '@/components/share/gitPlugin/useGitPluginController'
import { gitProvider } from './provider'

export default function ImportProject() {
    const git = useGitPluginController({ shareRouteId: 'repository-import', share: null }, true)
    const provider = gitProvider(git.input)
    const progress = git.syncProgress
    return <form className='grid gap-2 text-sm' onSubmit={async event => {
        event.preventDefault()
        if (!provider || git.pending || (git.githubToken && provider !== 'GitHub')) return
        const form = event.currentTarget
        const gitlabToken = provider==='GitLab' ? String(new FormData(form).get('gitlabToken') || '').trim() : ''
        const input = form.elements.namedItem('gitlabToken')
        if (input instanceof HTMLInputElement) input.value = ''
        await git.syncRepository('import', { gitlabToken })
        git.setGitHubToken('')
    }}>
        <fieldset disabled={!!git.pending} className='flex min-w-0 items-center gap-3 rounded-xl border border-ui-border bg-ui-panel p-2 pl-4'>
            <GitBranch size={16} className='text-ui-muted'/>
            <input type='url' required aria-label='GitHub or GitLab HTTPS repository URL'
                placeholder='Paste a GitHub or GitLab URL' spellCheck={false} autoComplete='off'
                className='min-w-0 flex-1 py-2' value={git.input} onChange={event => {
                    git.setInput(event.target.value)
                    git.setGitHubToken('')
                }}/>
            <button title='Import into a new workspace' aria-label='Import into a new workspace' disabled={!provider}
                className='rounded-lg bg-ui-raised p-2 disabled:opacity-40'>
                {git.pending ? <LoaderCircle size={17} className='animate-spin'/> : <ArrowRight size={17}/>}
            </button>
        </fieldset>
        {provider === 'GitLab' && <details data-private>
            <summary className='cursor-pointer text-xs text-ui-muted'>Private GitLab repository</summary>
            <input type='password' name='gitlabToken' key={git.input} aria-label='One-time GitLab token' placeholder='GitLab read_repository token'
                disabled={!!git.pending} autoComplete='off' className='mt-2 w-full rounded-lg border border-ui-border bg-ui-panel px-3 py-2'/>
            <p className='mt-1 text-xs text-ui-muted'>This token is used once. Enter it again to deploy.</p>
        </details>}
        {provider === 'GitHub' && <details data-private>
            <summary className='cursor-pointer text-xs text-ui-muted'>Private GitHub repository</summary>
            <input type='password' aria-label='Save a GitHub token for this repository' placeholder='GitHub access token'
                disabled={!!git.pending} value={git.githubToken} autoComplete='off' onChange={e=>git.setGitHubToken(e.target.value)}
                className='mt-2 w-full rounded-lg border border-ui-border bg-ui-panel px-3 py-2'/>
            <p className='mt-1 text-xs text-ui-muted'>Importing saves the token for this repository.</p>
        </details>}
        <div role='status' className='text-xs text-ui-muted'>
            {git.error ? 'Import failed. Check repository access and try again.' :
                git.pending && progress ? `Copying files · ${progress.syncedFiles} / ${progress.totalFiles}` :
                    git.pending ? 'Fetching repository…' : provider === 'GitLab' ? '' :
                        git.input && !provider ? 'Use the HTTPS root URL without credentials or a branch path.' : ''}
        </div>
    </form>
}

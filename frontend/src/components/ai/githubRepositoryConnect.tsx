import { FolderGit2, FolderPlus, KeyRound } from 'lucide-react'
import { useState } from 'react'
import ErrorNotice from '@/components/error/errorNotice'
import { WorkspacePrimaryAction } from './workbenchPaneDisplay'
import { CreateRepository, PrivateRepositoryAccess, RepositoryPicker, type GitHubRepository } from './githubRepositoryOptions'

type GitHubRepositoryConnectProps = {
    importInput: string
    githubToken: string
    importError: string | null
    importPending: boolean
    onImportInputChange: (value: string) => void
    onGitHubTokenChange: (value: string) => void
    onImportRepo: (inputOverride?: string) => void | Promise<void>
    onCreateRepository: (name: string) => unknown | Promise<unknown>
}

export function GitHubRepositoryConnect({ importInput, githubToken, importError, importPending,
    onImportInputChange, onGitHubTokenChange, onImportRepo, onCreateRepository,
}: GitHubRepositoryConnectProps) {
    const [panel, setPanel] = useState('')
    const actions = [
        ['add', 'Add a repository', FolderGit2],
        ['create', 'Create a repository', FolderPlus],
        ['access', 'Private repository access', KeyRound],
    ] as const
    const [repositoryName, setRepositoryName] = useState('')
    const [githubUsername, setGitHubUsername] = useState('')
    const [connectedUsername, setConnectedUsername] = useState('')
    const [githubRepositories, setGitHubRepositories] = useState<GitHubRepository[]>([])
    const [selectedGitHubRepository, setSelectedGitHubRepository] = useState('')
    const [connectingGitHub, setConnectingGitHub] = useState(false)
    const [githubConnectError, setGitHubConnectError] = useState<string | null>(null)

    async function connectGitHub(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const username = githubUsername.trim().replace(/^@/, '')
        if (!username) return
        setConnectingGitHub(true)
        setGitHubConnectError(null)
        try {
            const response = await fetch(
                `https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`,
                { headers: { Accept: 'application/vnd.github+json' } },
            )
            const body = await response.json().catch(() => null) as
                | Array<{ full_name?: string, private?: boolean }>
                | { message?: string }
                | null
            if (!response.ok || !Array.isArray(body)) {
                const message = !Array.isArray(body) ? body?.message : null
                throw new Error(message || 'Unable to load public repositories for that GitHub username.')
            }
            const repositories = body.flatMap(repo => typeof repo.full_name === 'string'
                ? [{ fullName: repo.full_name, private: repo.private === true }]
                : [])
            setConnectedUsername(username)
            setGitHubRepositories(repositories)
            setSelectedGitHubRepository(repositories[0]?.fullName || '')
        } catch (error) {
            setGitHubConnectError(error instanceof Error ? error.message : 'Unable to connect to GitHub.')
            setGitHubRepositories([])
            setConnectedUsername('')
        } finally {
            setConnectingGitHub(false)
        }
    }

    return <section aria-label='Connect to GitHub' className='min-w-0 space-y-3'>
        <div className='flex items-center justify-between gap-2'>
            <h3 className='min-w-0 text-sm font-medium text-ui-text'>Connect to GitHub</h3>
            <div role='group' aria-label='Repository tools' className='flex shrink-0 items-center gap-0.5'>
                {actions.map(([key, label, Icon]) => <button key={key} type='button' title={label}
                    aria-label={label} aria-expanded={panel === key} aria-controls={'repo-' + key}
                    onClick={() => setPanel(panel === key ? '' : key)}
                    className='grid size-8 place-items-center rounded-lg text-ui-muted hover:bg-ui-panel hover:text-ui-text aria-expanded:bg-ui-primary/10 aria-expanded:text-ui-primary'>
                    <Icon size={16} />
                </button>)}
            </div>
        </div>
        <form className='grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2' onSubmit={connectGitHub}>
            <input
                aria-label='GitHub username'
                autoComplete='username'
                value={githubUsername}
                onChange={event => setGitHubUsername(event.target.value)}
                placeholder='Enter username'
                className={[
                    'min-w-0 w-full rounded-lg bg-ui-raised px-3 py-2 text-sm',
                    'text-ui-text border border-ui-border focus:border-ui-primary placeholder:text-ui-muted',
                ].join(' ')}
            />
            <WorkspacePrimaryAction
                type='submit'
                disabled={!githubUsername.trim() || connectingGitHub}
                hover
                className='text-xs'
            >
                {connectingGitHub ? 'Connecting…' : 'Connect'}
            </WorkspacePrimaryAction>
        </form>
        {connectedUsername ? <p className='text-xs text-ui-muted'>Connected to @{connectedUsername}</p> : null}
        {githubConnectError ? <ErrorNotice compact message={githubConnectError} /> : null}
        <div id='repo-add' hidden={panel !== 'add'} className='rounded-lg border border-ui-border bg-ui-raised p-3 text-xs text-ui-muted'>
            <h4 className='font-medium text-ui-text'>Add a repository (optional)</h4>
            {connectedUsername ? <RepositoryPicker
                repositories={githubRepositories}
                selected={selectedGitHubRepository}
                pending={importPending}
                onSelect={setSelectedGitHubRepository}
                onAdd={() => void onImportRepo(selectedGitHubRepository)}
            /> : <p className='mt-2'>Connect with a GitHub username to browse public repositories.</p>}
            <form className='mt-3 grid grid-cols-1 gap-2 border-t border-ui-border/70 pt-3' onSubmit={event => {
                event.preventDefault()
                void onImportRepo()
            }}>
                <label htmlFor='workspace-repository-url' className='font-medium text-ui-text'>Add by URL</label>
                <input
                    id='workspace-repository-url'
                    value={importInput}
                    onChange={event => onImportInputChange(event.target.value)}
                    placeholder='owner/repo or repository URL'
                    className={[
                        'min-w-0 w-full rounded-lg bg-ui-panel px-3 py-2 text-sm',
                        'text-ui-text border border-ui-border focus:border-ui-primary placeholder:text-ui-muted',
                    ].join(' ')}
                />
                <WorkspacePrimaryAction
                    type='submit'
                    disabled={!importInput.trim() || importPending}
                    className='w-full min-w-0 text-xs'
                >
                    {importPending ? 'Adding…' : 'Add by URL'}
                </WorkspacePrimaryAction>
            </form>
            {importError ? <div className='mt-2'><ErrorNotice compact message={importError} /></div> : null}
        </div>
        <div id='repo-access' hidden={panel !== 'access'}><PrivateRepositoryAccess token={githubToken} onChange={onGitHubTokenChange} /></div>
        <div id='repo-create' hidden={panel !== 'create'}><CreateRepository name={repositoryName} onNameChange={setRepositoryName} onCreate={onCreateRepository} /></div>
    </section>
}

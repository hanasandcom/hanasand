import { WorkspacePrimaryAction } from './workbenchPaneDisplay'

export type GitHubRepository = { fullName: string, private: boolean }

export function RepositoryPicker({ repositories, selected, pending, onSelect, onAdd }: {
    repositories: GitHubRepository[]
    selected: string
    pending: boolean
    onSelect: (repository: string) => void
    onAdd: () => void
}) {
    return <div className='mt-2 grid grid-cols-1 gap-2'>
        <label htmlFor='workspace-github-repository' className='sr-only'>Choose a GitHub repository</label>
        <select
            id='workspace-github-repository'
            value={selected}
            onChange={event => onSelect(event.target.value)}
            className='min-w-0 w-full rounded-lg bg-ui-panel px-3 py-2 text-sm text-ui-text border border-ui-border focus:border-ui-primary'
        >
            {repositories.length ? repositories.map(repo => <option key={repo.fullName} value={repo.fullName}>
                {repo.fullName}{repo.private ? ' · Private' : ''}
            </option>) : <option value=''>No public repositories found</option>}
        </select>
        <WorkspacePrimaryAction type='button' disabled={!selected || pending} className='w-full min-w-0 text-xs' onClick={onAdd}>
            {pending ? 'Adding…' : 'Add repository'}
        </WorkspacePrimaryAction>
    </div>
}

export function PrivateRepositoryAccess({ token, onChange }: {
    token: string
    onChange: (value: string) => void
}) {
    return <div className='rounded-lg bg-ui-raised px-3 py-2 text-xs text-ui-muted border border-ui-border focus:border-ui-primary'>
        <h4 className='font-medium text-ui-text'>Private repository access (optional)</h4>
        <input
            aria-label='GitHub token for a private repository (optional)'
            value={token}
            onChange={event => onChange(event.target.value)}
            placeholder='GitHub token'
            type='password'
            autoComplete='off'
            spellCheck={false}
            className={[
                'mt-2 min-w-0 w-full rounded-lg bg-ui-panel px-3 py-2 text-sm',
                'text-ui-text border border-ui-border focus:border-ui-primary placeholder:text-ui-muted',
            ].join(' ')}
        />
        <p className='mt-2'>The token is sent with the repository request and cleared after it succeeds.</p>
    </div>
}

export function CreateRepository({ name, onNameChange, onCreate }: {
    name: string
    onNameChange: (value: string) => void
    onCreate: (name: string) => unknown | Promise<unknown>
}) {
    return <div className='rounded-lg bg-ui-raised px-3 py-2 text-xs text-ui-muted border border-ui-border focus:border-ui-primary'>
        <h4 className='font-medium text-ui-text'>Create a repository</h4>
        <form className='mt-2 grid grid-cols-1 gap-2' onSubmit={event => {
            event.preventDefault()
            if (name.trim()) void onCreate(name.trim())
        }}>
            <label htmlFor='workspace-repository-name' className='sr-only'>Repository name</label>
            <input
                id='workspace-repository-name'
                value={name}
                onChange={event => onNameChange(event.target.value)}
                placeholder='Repository name'
                className={[
                    'min-w-0 w-full rounded-lg bg-ui-panel px-3 py-2 text-sm',
                    'text-ui-text border border-ui-border focus:border-ui-primary placeholder:text-ui-muted',
                ].join(' ')}
            />
            <WorkspacePrimaryAction type='submit' disabled={!name.trim()} hover className='w-full min-w-0 text-xs'>
                Create repository
            </WorkspacePrimaryAction>
        </form>
    </div>
}

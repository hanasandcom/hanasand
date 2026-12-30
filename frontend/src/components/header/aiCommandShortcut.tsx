import dynamic from 'next/dynamic'
import type { AIWorkbenchInitialData } from '@/components/ai/workbench/initialData'

const AIPageClient = dynamic(() => import('@/app/ai/pageClient'), {
    ssr: false,
    loading: () => <p role='status' className='p-5 text-ui-muted'>Connecting to AI…</p>,
})

type Props = {
    isAuthenticated: boolean
    setup?: boolean
    query: string
    submit: boolean
    fullscreen: boolean
    onSubmitted: () => void
}

export default function AICommandShortcut({ isAuthenticated, ...shortcut }: Props) {
    const initialData: AIWorkbenchInitialData = {
        initialConversations: [],
        initialRepositories: [],
        initialDeployments: [],
        initialReleases: [],
        initialDeployQuota: null,
        initialOwnershipSummary: null,
        initialShares: [],
        initialRuntimeState: null,
        isAuthenticated,
        initialWorkspaceLoaded: !isAuthenticated,
        initialSessionExpired: false,
    }

    return <AIPageClient {...initialData} mode='compact' shortcut={shortcut} />
}

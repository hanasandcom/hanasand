import { cookies, headers } from 'next/headers'
import AIWorkspaceClientLoader from './AIWorkspaceClientLoader'

type AIWorkspaceRouteParams = Promise<{ id: string }>

export default async function AIWorkspacePage({ params }: { params?: AIWorkspaceRouteParams } = {}) {
    const [cookieStore, requestHeaders, routeParams] = await Promise.all([
        cookies(),
        headers(),
        params ?? Promise.resolve(undefined),
    ])
    const id = cookieStore.get('id')?.value
    const token = cookieStore.get('access_token')?.value
    return (
        <AIWorkspaceClientLoader
            initialConversations={[]}
            initialRepositories={[]}
            initialDeployments={[]}
            initialReleases={[]}
            initialDeployQuota={null}
            initialOwnershipSummary={null}
            initialShares={[]}
            initialRuntimeState={null}
            isAuthenticated={Boolean(id && token)}
            initialWorkspaceLoaded={!id || !token}
            initialSessionExpired={requestHeaders.get('x-hanasand-ai-session-expired') === '1'}
            {...(routeParams ? { initialConversationId: routeParams.id } : {})}
            mode='workspace'
        />
    )
}

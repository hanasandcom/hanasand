import { cookies } from 'next/headers'
import AIWorkspaceClientLoader from './AIWorkspaceClientLoader'

type AIWorkspaceRouteParams = Promise<{ id: string }>

export default async function AIWorkspacePage({ params }: { params?: AIWorkspaceRouteParams } = {}) {
    const [cookieStore, routeParams] = await Promise.all([
        cookies(),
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
            {...(routeParams ? { initialConversationId: routeParams.id } : {})}
            mode='workspace'
        />
    )
}

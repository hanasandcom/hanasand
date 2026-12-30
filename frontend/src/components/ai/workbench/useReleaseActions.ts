import { useCallback } from 'react'
import { useRouter } from 'next/navigation'
import type { WorkbenchState } from './useWorkbenchState'

export function useReleaseActions(state: WorkbenchState) {
    const { isAuthenticated, setStatusNotice } = state
    const router = useRouter()
    return useCallback((releaseId: string) => {
        if (!isAuthenticated) {
            setStatusNotice('Sign in to manage release history.')
            return
        }
        router.push('/deployments?compare=' + encodeURIComponent(releaseId) + '#release-controls')
    }, [isAuthenticated, router, setStatusNotice])
}

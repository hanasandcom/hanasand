import React from 'react'
import { createRoot } from 'react-dom/client'
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime'
import { PathnameContext, SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import WorkspaceProvider from '../../src/components/organizations/workspaceProvider'
import VMs from '../../src/components/profile/vms'

document.cookie = 'id=fixture'
document.cookie = 'access_token=fixture'
const router = { push() {}, refresh() {}, prefetch() {} } as unknown as React.ContextType<typeof AppRouterContext>
const inventory: VM[] = JSON.parse(document.getElementById('inventory')!.textContent!)
createRoot(document.getElementById('root')!).render(
    <AppRouterContext.Provider value={router}>
        <PathnameContext.Provider value='/vms'>
            <SearchParamsContext.Provider value={new URLSearchParams()}>
                <WorkspaceProvider initial={null} enabled>
                    <VMs vms={inventory} initialNow={Date.now()} />
                </WorkspaceProvider>
            </SearchParamsContext.Provider>
        </PathnameContext.Provider>
    </AppRouterContext.Provider>
)

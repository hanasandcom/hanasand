import { DashboardPage } from 'hanasand/dashboard'
import { Suspense } from 'react'
import { inventory } from './inventory'
import Explorer from './explorer'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Resources' }

export default function Resources() {
    return <DashboardPage>
        <Suspense fallback={<p role='status'>Loading resources…</p>}><Content /></Suspense>
    </DashboardPage>
}

async function Content() {
    const data = await inventory()
    if (!data) return <p>Sign in directly with your own account to view personal resources.</p>
    return <Explorer {...data} />
}

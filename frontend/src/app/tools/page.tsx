import { Suspense } from 'react'
import { buildRouteMetadata } from '../seo'
import Directory from './Directory'

export const metadata = buildRouteMetadata({
    title: 'Explore tools',
    description: 'Find tools for development, operations and security. See examples, access requirements and related tools.',
    path: '/tools',
})

export default function ToolsPage() {
    return <main className='mx-auto max-w-6xl px-5 py-10 text-ui-text md:px-10 md:py-16'>
        <h1 className='text-4xl font-medium tracking-tight md:text-5xl'>Explore tools</h1>
        <p className='mt-3 max-w-2xl text-ui-muted'>Choose a task to see an example and where to go next. Public tools may limit usage or require sign-in to save work.</p>
        <Suspense fallback={<p>Loading tools…</p>}><Directory /></Suspense>
    </main>
}

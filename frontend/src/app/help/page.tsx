import Link from 'next/link'
import { buildRouteMetadata } from '../seo'
import TaskGuides from './taskGuides'

export const metadata = buildRouteMetadata({
    title: 'Help center',
    description: 'Verify a code change, investigate slow services, review company exposures or get help with your account.',
    path: '/help',
})

const resources = [
    ['Service status', '/status'],
    ['Sign in or reset your password', '/login'],
    ['API keys and onboarding', '/developers#api-access'],
    ['Plans and usage', '/pricing'],
    ['Trust center', '/trust'],
    ['Email encryption', '/help/email-encryption'],
]

export default function HelpPage() {
    return (
        <main className='mx-auto max-w-4xl px-5 py-10 text-ui-text md:px-10 md:py-16'>
            <h1 className='text-4xl font-medium tracking-tight md:text-5xl'>Help center</h1>
            <nav aria-label='Help topics' className='my-6 grid gap-x-6 sm:grid-cols-2 md:grid-cols-3'>
                {resources.map(([label, href]) => (
                    <Link key={href} href={href} className='flex min-h-11 items-center text-sm font-semibold text-ui-primary hover:underline'>{label}</Link>
                ))}
            </nav>
            <TaskGuides />
            <h2 className='mt-8 text-xl font-semibold'>Still need help?</h2>
            <p className='mt-2 leading-7 text-ui-muted'>
                <Link className='font-semibold text-ui-primary underline' href='/support'>Contact support</Link> with the page, time and error message.
                Leave out passwords, tokens and private data.
            </p>
        </main>
    )
}

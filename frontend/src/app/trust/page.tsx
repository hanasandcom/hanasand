import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { buildRouteMetadata } from '../seo'

export const metadata = buildRouteMetadata({
    title: 'Trust center',
    description: 'Check service health, review how Hanasand handles data and report a security or privacy concern.',
    path: '/trust',
})

const topics = [
    {
        title: 'Who can access my data?',
        body: 'Hanasand uses authentication, access controls and activity logs to protect accounts. Organization owners manage membership, watchlists and the destinations that receive alerts. Review those destinations before sending sensitive information.',
        href: '/privacy#legal-section-9',
        action: 'Review organization responsibilities',
    },
    {
        title: 'Where does processing happen?',
        body: 'Hanasand and its service providers may process information in the countries where they operate. If your organization requires a specific region, ask support about the service you plan to use before uploading data.',
        href: '/privacy#legal-section-11',
        action: 'Read about providers and international processing',
    },
    {
        title: 'How long does Hanasand keep data?',
        body: 'Retention depends on the type of record, your configuration and legal or operational requirements. For a specific record, include the service and date range in your request.',
        href: '/privacy#legal-section-12',
        action: 'Read the retention policy',
    },
    {
        title: 'What does an encrypted email indicator mean?',
        body: 'Hanasand checks received message headers for evidence of encryption between mail servers. An encrypted connection covers one step of delivery. It does not establish end-to-end encryption.',
        href: '/help/email-encryption',
        action: 'Understand email transport encryption',
    },
]

export default function TrustPage() {
    return (
        <main className='mx-auto max-w-4xl px-5 py-10 text-ui-text md:px-10 md:py-16'>
            <h1 className='text-4xl font-medium tracking-tight md:text-5xl'>Trust center</h1>
            <nav aria-label='Service and policy links' className='mt-5 flex flex-wrap gap-x-6 text-sm font-semibold'>
                <Link className='py-3 hover:underline' href='/status'>Service status</Link>
                <Link className='py-3 hover:underline' href='/privacy'>Privacy policy</Link>
                <Link className='py-3 hover:underline' href='/terms'>Terms of use</Link>
                <Link className='py-3 hover:underline' href='/cookie-settings'>Cookie settings</Link>
            </nav>
            <section className='my-6 rounded-xl border border-ui-border bg-ui-panel p-5 md:p-7'>
                <h2 className='text-xl font-semibold'>Report a security concern or request your data</h2>
                <p className='mt-2 leading-7 text-ui-muted'>
                    Tell support which organization, account or integration is affected and what happened.
                    Leave out passwords, API keys and private records. If another organization controls your data, contact it first for access, corrections or deletion.
                </p>
                <Link href='/support' className='mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-ui-text px-5 text-sm font-semibold text-ui-canvas'>
                    Contact support <ArrowRight aria-hidden size={16} />
                </Link>
            </section>
            <div className='divide-y divide-ui-border'>
                {topics.map(topic => (
                    <section key={topic.href} className='py-6'>
                        <h2 className='text-lg font-semibold'>{topic.title}</h2>
                        <p className='mt-2 leading-7 text-ui-muted'>{topic.body}</p>
                        <Link href={topic.href} className='mt-2 inline-block py-2 text-sm font-semibold text-ui-primary underline underline-offset-4'>
                            {topic.action}
                        </Link>
                    </section>
                ))}
            </div>
        </main>
    )
}

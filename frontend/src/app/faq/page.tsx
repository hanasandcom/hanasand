import Knowledge from '../faqClient'
import { buildRouteMetadata } from '../seo'

export const metadata = buildRouteMetadata({
    title: 'Frequently asked questions',
    description: 'Search answers about Hanasand tools, account access, billing, monitoring and security.',
    path: '/faq',
})

export default function FAQPage() {
    return <Knowledge faq />
}

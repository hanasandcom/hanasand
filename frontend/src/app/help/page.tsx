import Knowledge from '../faqClient'
import { buildRouteMetadata } from '../seo'

export const metadata = buildRouteMetadata({
    title: 'Help center',
    description: 'Find step-by-step guides for Hanasand AI, workspaces, APIs, infrastructure, monitoring and account access.',
    path: '/help',
})

export default function HelpPage() {
    return <Knowledge />
}

import { buildRouteMetadata } from '../seo'
import Demo from './Demo'

export const metadata = buildRouteMetadata({
    title: 'Interactive incident demo',
    description: 'Investigate a fictional supplier alert and print the resulting incident report. No account required.',
    path: '/demo',
})

export default function DemoPage() {
    return <Demo />
}

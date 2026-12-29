import type { Metadata } from 'next'
import SandboxApplication from './_browser/SandboxApplication'

export const metadata: Metadata = {
    title: 'Sandbox',
    description: 'Open a URL in an isolated browser and review saved runs.',
}

export const dynamic = 'force-dynamic'

export default function SandboxPage() {
    return <SandboxApplication />
}

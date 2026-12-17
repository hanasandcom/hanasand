import type { Metadata } from 'next'
import LegalPage from '@/components/legal/legalPage'
import { buildRouteMetadata } from '../../seo'

export const metadata: Metadata = buildRouteMetadata({
    title: 'Email encryption',
    description: 'How Hanasand reports transport-encryption evidence for individual email messages.',
    path: '/help/email-encryption',
})

export default function EmailEncryptionHelpPage() {
    return (
        <LegalPage
            eyebrow='Help'
            title='How email transport encryption works'
            description='Hanasand shows the transport-security evidence available in the received message headers.'
            sections={[
                {
                    title: 'Encryption in transit',
                    body: 'Mail servers can use Transport Layer Security (TLS) when transferring a message between servers. This protects that individual connection while it is in transit. The sender’s and recipient’s mail servers may use different connections and security settings.',
                },
                {
                    title: 'What Hanasand shows',
                    body: 'For each message, Hanasand checks its Received headers for explicit TLS or encrypted SMTP evidence. When the headers report a protocol or cipher, the message details show it. If no such evidence is present, Hanasand says that transport details were not reported; this does not prove that every transfer was unencrypted.',
                },
                {
                    title: 'What this does not mean',
                    body: 'Transport encryption is not end-to-end encryption. Message content may be readable by mail providers and systems that handle the message. A TLS indicator describes the reported server-to-server transport evidence, not the complete security of every hop or the message content at rest.',
                },
            ]}
        />
    )
}

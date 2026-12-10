import {
    ActivityIcon,
    BellRing,
    BookOpen,
    Code2,
    FileJson,
    Gauge,
    LockKeyhole,
    Radar,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react'

export const productItems = [
    {
        title: 'Dark Web Monitoring',
        detail: 'Company and vendor alerts from watched exposure sources.',
        href: '/findings',
        icon: BellRing,
    },
    {
        title: 'Security Monitoring',
        detail: 'Find suspicious logins and other security events.',
        href: '/solutions/security-monitoring',
        icon: ShieldAlert,
    },
    {
        title: 'Security Scanner',
        detail: 'Safe validation scans for approved Hanasand assets.',
        href: '/solutions/scanner',
        icon: ShieldAlert,
    },
    {
        title: 'Threat Search',
        detail: 'Search companies, groups, source changes, and alert context.',
        href: '/ti',
        icon: Radar,
    },
    {
        title: 'Browser Sandbox',
        detail: 'Investigate websites in an isolated browser session.',
        href: '/sandbox',
        icon: Code2,
    },
    {
        title: 'Organizations',
        detail: 'Manage members, shared watchlists, alert scope, and destinations.',
        href: '/organizations',
        icon: ShieldCheck,
    },
]

export const developerItems = [
    {
        title: 'API overview',
        detail: 'Get started with the Hanasand API.',
        href: '/developers',
        icon: Code2,
    },
    {
        title: 'API keys and onboarding',
        detail: 'Create an organization, get a key, and make your first request.',
        href: '/developers#api-access',
        icon: ShieldCheck,
    },
    {
        title: 'API reference',
        detail: 'Browse endpoints, access requirements, and key scopes.',
        href: '/developers#endpoints',
        icon: BookOpen,
    },
    {
        title: 'TypeScript client',
        detail: 'Generate types and connect your application.',
        href: '/developers#clients',
        icon: Code2,
    },
    {
        title: 'OpenAPI JSON',
        detail: 'Download the API specification.',
        href: '/api/openapi/ti',
        icon: FileJson,
    },
]

export const resourceItems = [
    {
        title: 'Status',
        detail: 'Service health and current uptime.',
        href: '/status',
        icon: ActivityIcon,
    },
    {
        title: 'Service Checks',
        detail: 'Permitted endpoint checks for URLs you control.',
        href: '/test',
        icon: Gauge,
    },
    {
        title: 'Check Password',
        detail: 'Check a password hash while sending only a short prefix.',
        href: '/pwned',
        icon: LockKeyhole,
    },
    {
        title: 'About Hanasand',
        detail: 'Product notes, ownership, and current Hanasand direction.',
        href: '/about',
        icon: BookOpen,
    },
]

export const navigationGroups = [
    { label: 'Product', items: productItems },
    { label: 'Developers', items: developerItems },
    { label: 'Resources', items: resourceItems },
]

export type NavigationItem = (typeof productItems)[number]

import {
    ActivityIcon,
    BellRing,
    BookOpen,
    Code2,
    Gauge,
    LockKeyhole,
    Radar,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react'

export const productItems = [
    {
        title: 'Dark Web Monitoring',
        detail: 'Notifies you when your company appears on the dark web.',
        href: '/findings',
        icon: BellRing,
    },
    {
        title: 'Security Monitoring',
        detail: 'Detect threats across your entire environment.',
        href: '/solutions/security-monitoring',
        icon: ShieldAlert,
    },
    {
        title: 'Security Scanner',
        detail: 'Scan your environment for vulnerabilities.',
        href: '/solutions/scanner',
        icon: ShieldAlert,
    },
    {
        title: 'Threat Search',
        detail: 'Search threat actors for targets and techniques, or companies for recent attacks and likely attackers.',
        href: '/ti',
        icon: Radar,
    },
    {
        title: 'Browser Sandbox',
        detail: 'Investigate websites safely.',
        href: '/sandbox',
        icon: Code2,
    },
]

export const developerItems = [
    {
        title: 'API',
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
        title: 'Documentation',
        detail: 'Browse endpoints, access requirements, and key scopes.',
        href: '/developers#endpoints',
        icon: BookOpen,
    },
]

export const resourceItems = [
    {
        title: 'Status',
        detail: 'Service health and uptime.',
        href: '/status',
        icon: ActivityIcon,
    },
    {
        title: 'Service Checks',
        detail: 'Load test your websites and APIs.',
        href: '/test',
        icon: Gauge,
    },
    {
        title: 'Check Password',
        detail: 'Check whether a password has been compromised.',
        href: '/pwned',
        icon: LockKeyhole,
    },
    {
        title: 'About',
        detail: 'Meet the team, our vision, and history.',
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

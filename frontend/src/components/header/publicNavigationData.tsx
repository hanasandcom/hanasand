import {
    ActivityIcon,
    BellRing,
    BookOpen,
    Code2,
    Gauge,
    Layers,
    Server,
    LockKeyhole,
    Radar,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react'

export const productItems = [
    { title: 'Get started', detail: 'Choose your first task.', href: '/getting-started', icon: BookOpen },
    { title: 'Interactive demo', detail: 'Investigate a fictional alert.', href: '/demo', icon: Radar },
    { title: 'Explore all tools', detail: 'Search by task and check access.', href: '/tools', icon: Layers },
    { title: 'Build', detail: 'AI, workspaces, repositories and APIs.', href: '/tools?area=Build', icon: Code2 },
    { title: 'Run', detail: 'Machines, containers, checks and logs.', href: '/tools?area=Run', icon: Server },
    { title: 'Secure', detail: 'Threats, investigations and monitoring.', href: '/tools?area=Secure', icon: ShieldCheck },
]

export const solutionItems = [
    {
        title: 'Dark Web Monitoring',
        detail: 'Notifies you when your company appears on the dark web.',
        href: '/tools/findings',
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
        detail: 'Search threat actors for targets and techniques.',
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
    { title: 'TypeScript client', detail: 'Use the API in your project.', href: '/developers#clients', icon: Code2 },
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
    { title: 'Exposure trends', detail: 'Compare recent claims by actor and country.', href: '/intelligence', icon: Radar },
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
    { label: 'Products', items: productItems },
    { label: 'Solutions', items: solutionItems },
    { label: 'Developers', items: developerItems },
    { label: 'Resources', items: resourceItems },
]

export type NavigationItem = (typeof productItems)[number]

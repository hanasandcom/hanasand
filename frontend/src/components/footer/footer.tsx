'use client'

import config from '@/config'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Activity, ArrowUpRight, BellRing, BookOpen, Code2, Gauge, LockKeyhole, Radar, ShieldCheck, Waypoints } from 'lucide-react'
import isSharePath from '@/utils/routes/isSharePath'
import BrandLogo from '@/components/brand/brandLogo'
import type { ServiceStatus } from '@/utils/status/getStatus'

const footerGroups = [
    {
        title: 'Product',
        links: [
            { label: 'Monitoring', href: '/findings', icon: BellRing },
            { label: 'Threat Intelligence', href: '/ti', icon: Radar },
            { label: 'Organizations', href: '/organizations', icon: ShieldCheck },
            { label: 'All tools', href: '/tools', icon: Waypoints },
        ],
    },
    {
        title: 'Solutions',
        links: [
            { label: 'API docs', href: '/developers', icon: Code2 },
            { label: 'Pricing', href: '/pricing', icon: Activity },
        ],
    },
    {
        title: 'Developers',
        links: [
            { label: 'Support', href: '/support', icon: ArrowUpRight },
            { label: 'Status', href: '/status', icon: Activity },
            { label: 'Service Checks', href: '/test', icon: Gauge },
            { label: 'Check Password', href: '/pwned', icon: LockKeyhole },
        ],
    },
    {
        title: 'Company',
        links: [
            { label: 'About', href: '/about', icon: BookOpen },
            { label: 'Contact', href: '/contact', icon: ArrowUpRight },
            { label: 'Trust', href: '/trust', icon: ShieldCheck },
            { label: 'Help', href: '/help', icon: BookOpen },
        ],
    },
]

export default function Footer() {
    const pathname = usePathname()
    const isShare = isSharePath(pathname)
    const year = new Date().getFullYear()
    const [releaseCommit, setReleaseCommit] = useState(process.env.NEXT_PUBLIC_HANASAND_RELEASE_COMMIT || '')
    const isValidReleaseCommit = /^[0-9a-f]{7,40}$/i.test(releaseCommit)
    const [publicStatus, setPublicStatus] = useState<ServiceStatus['overall'] | 'unknown' | 'checking'>('checking')

    useEffect(() => {
        let mounted = true
        const refreshStatus = async() => {
            try {
                const response = await fetch('/api/status?summary=true', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
                if (!response.ok) throw new Error('Status unavailable')
                const revision = response.headers.get('x-frontend-release')
                if (mounted && revision && /^[0-9a-f]{7,40}$/i.test(revision)) setReleaseCommit(revision)
                const status = await response.json() as ServiceStatus
                const current = status.monitoring === 'live' || status.checks.some(check => check.checked_at && check.status !== 'unknown')
                if (mounted) setPublicStatus(current ? status.overall : 'unknown')
            } catch { if (mounted) setPublicStatus('unknown') }
        }

        void refreshStatus()
        const refresh = window.setInterval(refreshStatus, 60000)
        return () => {
            mounted = false
            window.clearInterval(refresh)
        }
    }, [])

    const statusCopy = footerStatusCopy(publicStatus)

    return (
        <footer className={`site-chrome ${isShare ? 'hidden' : ''} w-full border-t border-ui-border bg-ui-canvas px-4 pb-8 pt-12 text-sm text-ui-muted md:px-8`}>
            <section className='mx-auto grid w-full max-w-7xl gap-8 lg:grid-cols-[1.05fr_2fr]'>
                <div className='min-w-0'>
                    <BrandLogo />
                    <p className='mt-4 max-w-md text-sm leading-6 text-ui-muted'>
                        Know what’s coming before it strikes.
                    </p>
                </div>

                <nav aria-label='Footer' className='grid gap-8 sm:grid-cols-2 lg:grid-cols-4'>
                    {footerGroups.map((group) => (
                        <div key={group.title}>
                            <h2 className='mb-3 text-sm font-semibold text-ui-text'>{group.title}</h2>
                            <div className='grid gap-1'>
                                {group.links.map((link) => {
                                    const Icon = link.icon
                                    return (
                                        <Link
                                            key={`${group.title}-${link.label}-${link.href}`}
                                            href={link.href}
                                            className='inline-flex w-fit items-center gap-2 py-1.5 text-sm font-medium text-ui-muted transition-colors hover:text-ui-text'
                                        >
                                            {Icon ? <Icon className='h-3.5 w-3.5 text-ui-danger' /> : null}
                                            {link.label}
                                        </Link>
                                    )
                                })}
                            </div>
                        </div>
                    ))}
                </nav>
            </section>

            <section className='mx-auto mt-10 flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-ui-border pt-6 text-sm text-ui-muted'>
                <Link href='/status' className='inline-flex min-h-9 items-center gap-2 font-semibold text-ui-text'>
                    <span className={`h-2.5 w-2.5 rounded-full shadow-sm ${statusCopy.dotClass}`} />
                    {statusCopy.label}
                </Link>
                <div className='flex flex-wrap items-center gap-x-6 gap-y-2'>
                    <Link href='/terms' className='inline-flex min-h-9 items-center hover:text-ui-text'>Terms of use</Link>
                    <Link href='/privacy' className='inline-flex min-h-9 items-center hover:text-ui-text'>Privacy policy</Link>
                    <Link href='/cookies' className='inline-flex min-h-9 items-center hover:text-ui-text'>Cookie policy</Link>
                    <Link href='/cookie-settings' className='inline-flex min-h-9 items-center hover:text-ui-text'>Cookie settings</Link>
                    <span>© {year} Hanasand</span>
                </div>
                {isValidReleaseCommit ? (
                    <a href={`https://github.com/eirikhanasand/hanasand/commit/${releaseCommit}`} target='_blank' rel='noopener noreferrer' className='hover:text-ui-text' aria-label={`Version ${config.version}`} title='View deployed source commit'>
                        v{config.version}
                    </a>
                ) : (
                    <span>v{config.version}</span>
                )}
            </section>
        </footer>
    )
}

function footerStatusCopy(status: ServiceStatus['overall'] | 'unknown' | 'checking') {
    if (status === 'checking') return { label: 'Checking status', dotClass: 'bg-ui-muted' }
    if (status === 'up') {
        return { label: 'All services running', dotClass: 'bg-ui-success' }
    }
    if (status === 'down') {
        return { label: 'Service interruption', dotClass: 'bg-ui-danger' }
    }
    if (status === 'degraded') {
        return { label: 'Status degraded', dotClass: 'bg-ui-warning' }
    }

    return { label: 'Monitoring unavailable', dotClass: 'bg-ui-muted' }
}

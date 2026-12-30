'use client'

import ClimateLink from '@/components/ClimateLink'
import config from '@/config'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import isSharePath from '@/utils/routes/isSharePath'
import BrandLogo from '@/components/brand/brandLogo'
import type { ServiceStatus } from '@/utils/status/getStatus'

const footerGroups = [
    { title: 'Products', links: [
        ['Hanasand AI', '/ai'], ['Workspaces', '/s'], ['Monitoring', '/findings'], ['Organizations', '/organizations'], ['All tools', '/tools'],
    ] },
    { title: 'Security', links: [
        ['Threat Intelligence', '/ti'], ['Sandbox', '/sandbox'], ['Check Password', '/pwned'], ['Service checks', '/test'],
    ] },
    { title: 'Developers', links: [
        ['API docs', '/developers'], ['Downloads', '/download'], ['Support', '/support'], ['Status', '/status'], ['Pricing', '/pricing'],
    ] },
    { title: 'Company', links: [
        ['About', '/about'], ['Contact', '/contact'], ['Trust', '/trust'], ['Help', '/help'],
    ] },
] as const

function FooterWaves() {
    return (
        <svg aria-hidden='true' viewBox='0 0 1440 118' preserveAspectRatio='none' className='block h-16 w-full overflow-visible sm:h-28'>
            <defs>
                <linearGradient id='footer-tide'>
                    <stop stopColor='#e9ad53' />
                    <stop offset='.33' stopColor='#62bfac' />
                    <stop offset='.7' stopColor='#649de6' />
                    <stop offset='1' stopColor='#be91e8' />
                </linearGradient>
            </defs>
            <g fill='none' stroke='url(#footer-tide)' strokeWidth='1'>
                {Array.from({ length: 18 }, (_, i) => (
                    <path key={i} opacity={0.68 - i * 0.032}
                        d={`M0 ${72 - i * 3} C240 ${-105 + i * 13} 390 ${184 - i * 9} 720 ${67 + i * 2} S1150 ${4 + i * 9} 1440 ${60 - i * 3}`} />
                ))}
            </g>
        </svg>
    )
}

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
        <footer className={`site-chrome ${isShare ? 'hidden' : ''} w-full overflow-x-clip bg-ui-canvas pb-8 text-sm text-ui-muted`}>
            <FooterWaves />
            <div className='px-5 md:px-8'>
                <section className='mx-auto grid max-w-7xl gap-9 pt-6 lg:grid-cols-[1fr_3fr]'>
                    <div className='flex flex-wrap items-center justify-between gap-4 lg:flex-col lg:items-start lg:justify-start'>
                        <BrandLogo />
                        <Link href='/status' className='inline-flex min-h-9 items-center gap-2 rounded-full border border-ui-border px-3 text-xs text-ui-text'>
                            <span className={`size-2 rounded-full shadow-sm ${statusCopy.dotClass}`} />
                            {statusCopy.label}
                        </Link>
                    </div>
                    <nav aria-label='Footer' className='grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-4'>
                        {footerGroups.map(({ title, links }) => (
                            <div key={title}>
                                <h2 className='mb-2 text-sm font-semibold text-ui-text'>{title}</h2>
                                {links.map(([label, href]) => (
                                    <Link key={href} href={href}
                                        className='flex min-h-9 w-fit items-center transition-colors hover:text-ui-text hover:underline hover:underline-offset-4'>
                                        {label}
                                    </Link>
                                ))}
                            </div>
                        ))}
                    </nav>
                </section>

                <section className='mx-auto mt-10 flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-ui-border pt-5 text-xs text-ui-muted'>
                    <div className='flex flex-wrap items-center gap-x-5 gap-y-1'>
                        <Link href='/terms' className='inline-flex min-h-9 items-center hover:text-ui-text'>Terms of use</Link>
                        <Link href='/privacy' className='inline-flex min-h-9 items-center hover:text-ui-text'>Privacy policy</Link>
                        <Link href='/cookies' className='inline-flex min-h-9 items-center hover:text-ui-text'>Cookie policy</Link>
                        <Link href='/cookie-settings' className='inline-flex min-h-9 items-center hover:text-ui-text'>Cookie settings</Link>
                        <span>© {year} Hanasand</span>
                        <ClimateLink compact />
                    </div>
                    {isValidReleaseCommit ? (
                        <a href={`https://github.com/hanasandcom/hanasand/commit/${releaseCommit}`} target='_blank' rel='noopener noreferrer' className='hover:text-ui-text' aria-label={`Version ${config.version}`} title='View deployed source commit'>
                            v{config.version}
                        </a>
                    ) : (
                        <span>v{config.version}</span>
                    )}
                </section>
            </div>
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

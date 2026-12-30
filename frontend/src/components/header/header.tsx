'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import ThemeSwitch from '@/components/theme/themeSwitch'
import { hasAppSidebar, isStudioPath } from '@/utils/routes/appRoutes'
import Menu from '@/components/menu/menu'
import Link from 'next/link'
import { Bell } from 'lucide-react'
import SiteSearch from './siteSearch'
import AccountMenu from './accountMenu'
import IdentitySignInLink from './identitySignInLink'
import { PublicDesktopNavigation, PublicMobileMenu } from './publicNavigation'
import { OrganizationSwitcher } from '@/components/organizations/workspaceProvider'
import SupportAssistant from '@/components/support/supportAssistant'
import { useMobileNavigation } from '@/components/layout/mobileNavigation'
import { isAppSurfacePath } from '@/components/layout/appSurface'
import { readRecentUsers, type RecentUser, rememberCurrentUser } from '@/utils/auth/savedProfiles'
import { getCookie, removeCookie } from '@/utils/cookies/cookies'
import { Header as SharedHeader } from 'hanasand'

export default function Header({
    token,
    id,
    username,
    path: serverPath,
}: {
    token: boolean;
    id: string;
    username: string;
    path: string;
}) {
    const mobile = useMobileNavigation()
    const pathname = usePathname() || serverPath
    const [recentUsers, setRecentUsers] = useState<RecentUser[]>([])
    const [showRecentSignIn, setShowRecentSignIn] = useState(false)
    const isAiWorkbench = pathname.startsWith('/ai') && pathname !== '/ai/window'
    const isAppSurface = isAppSurfacePath(pathname, {
        sidebarVisible: hasAppSidebar(pathname) &&
      (token || isStudioPath(pathname)),
        loggedInTi: token && (pathname === '/ti' || pathname.startsWith('/ti/')),
        aiPath: pathname.endsWith('/ai') || pathname.includes('/ai/'),
    })
    useEffect(() => {
        if (token && id) rememberCurrentUser()
        setRecentUsers(readRecentUsers())
        const promptSignIn = () => {
            if (getCookie('ai_signin_prompt') !== '1') return
            removeCookie('ai_signin_prompt')
            setShowRecentSignIn(true)
        }
        const showPrompt = () => setShowRecentSignIn(true)
        promptSignIn()
        window.addEventListener('hanasand:ai-signin-prompt', showPrompt)
        return () => window.removeEventListener('hanasand:ai-signin-prompt', showPrompt)
    }, [id, token])

    if (isAiWorkbench) {
        return (
            <div
                data-site-header
                className='site-chrome fixed left-0 top-0 z-1000 w-full border-b border-ui-border bg-ui-panel text-ui-text px-4 sm:px-6'
            >
                <SharedHeader
                    brandHref='/'
                    logoSrc='/hanasand-logo-transparent.png'
                    links={[]}
                    className='mx-auto h-14 w-full justify-between gap-3'
                    actions={
                        <div className='flex min-w-0 items-center gap-2'>
                            <PublicDesktopNavigation />
                            {token && <div className='[body:has([data-mail-message-reader])_&]:hidden'>
                                <OrganizationSwitcher />
                            </div>}
                            <ThemeSwitch />
                            <SiteSearch id={id} token={token} />
                            {token && <Link href='/notifications' aria-label='Notifications' title='Notifications'
                                className='hidden size-9 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised md:grid'>
                                <Bell size={17}/></Link>}
                            <AccountMenu
                                token={token}
                                id={id}
                                username={username}
                                pathname={pathname}
                                recentUsers={recentUsers}
                                autoOpen={showRecentSignIn}
                            />
                            <PublicMobileMenu key={pathname} token={token} pathname={pathname} />
                        </div>
                    }
                />
            </div>
        )
    }

    return (
        <div
            data-site-header
            className={[
                'site-chrome fixed left-0 top-0 z-1000 w-full border-b border-ui-border bg-ui-panel',
                'text-ui-text px-3 sm:px-5 md:px-10 lg:px-16',
            ].join(' ')}
        >
            <SharedHeader
                brandHref='/'
                logoSrc='/hanasand-logo-transparent.png'
                links={[]}
                className={[
                    'mx-auto h-18 w-full max-w-7xl flex-nowrap! justify-between gap-2! sm:gap-5!',
                    '[&>nav:empty]:hidden! [&>div]:min-w-0 [&>div]:flex-1',
                    'max-[440px]:[&>a>span]:sr-only',
                ].join(' ')}
                actions={
                    <div className='flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-2'>
                        <PublicDesktopNavigation />
                        {token && <div className='min-w-0 [body:has([data-mail-message-reader])_&]:hidden'>
                            <OrganizationSwitcher />
                        </div>}
                        {token
                            ? (
                                <Link
                                    href='/dashboard'
                                    className={[
                                        'hidden h-10 items-center gap-2 rounded-lg border border-ui-border px-3 text-sm font-semibold',
                                        'text-ui-muted transition hover:bg-ui-raised hover:text-ui-text sm:inline-flex sm:px-4',
                                    ].join(' ')}
                                >
                                    <span>Dashboard</span>
                                </Link>
                            )
                            : (
                                <IdentitySignInLink
                                    returnToPath={pathname}
                                    className={[
                                        'inline-flex h-10 items-center rounded-lg border border-ui-border px-2 text-sm max-[360px]:text-xs',
                                        'font-semibold text-ui-muted transition hover:bg-ui-raised hover:text-ui-text sm:px-4',
                                    ].join(' ')}
                                >
                                    <span>Dashboard</span>
                                </IdentitySignInLink>
                            )}
                        <SiteSearch id={id} token={token} />
                        {token && <Link href='/notifications' aria-label='Notifications' title='Notifications'
                            className='hidden size-9 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised md:grid'>
                            <Bell size={17}/></Link>}
                        <span className='[&_button]:w-10'>
                            <ThemeSwitch />
                        </span>
                        <AccountMenu
                            token={token}
                            id={id}
                            username={username}
                            pathname={pathname}
                            recentUsers={recentUsers}
                            autoOpen={showRecentSignIn}
                        />
                        <PublicMobileMenu
                            key={pathname}
                            token={token}
                            pathname={pathname}
                        />
                        {mobile.enabled && <Menu />}
                    </div>
                }
            />
            <SupportAssistant internal={isAppSurface} />
        </div>
    )
}

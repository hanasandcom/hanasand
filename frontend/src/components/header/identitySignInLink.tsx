'use client'

import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { identityLoginHrefForCurrentPage } from '@/utils/auth/identityRedirect'

type Props = {
    children: ReactNode
    className?: string
    returnToPath?: string
    username?: string
    ariaLabel?: string
}

export default function IdentitySignInLink({ children, className, returnToPath = '/dashboard', username, ariaLabel }: Props) {
    const fallback = identityLoginHrefForCurrentPage('https://hanasand.com', returnToPath)
    const [href, setHref] = useState(fallback)

    useEffect(() => {
        setHref(buildHref(window.location.origin, window.location.pathname, window.location.search, username))
    }, [username])

    function followIdentity(event: MouseEvent<HTMLAnchorElement>) {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        window.location.assign(buildHref(window.location.origin, window.location.pathname, window.location.search, username))
    }

    return <a href={href} onClick={followIdentity} className={className} aria-label={ariaLabel}>{children}</a>
}

function buildHref(origin: string, pathname: string, search: string, username?: string) {
    const destination = new URL(identityLoginHrefForCurrentPage(origin, pathname, search))
    if (username) destination.searchParams.set('username', username)
    return destination.toString()
}

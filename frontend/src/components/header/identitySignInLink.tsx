'use client'

import type { ReactNode } from 'react'
import { identityAuthUrl } from '@/utils/auth/identityRedirect'

type Props = {
    children: ReactNode
    className?: string
    returnToPath?: string
    ariaLabel?: string
    username?: string
}

export default function IdentitySignInLink({
    children,
    className,
    returnToPath = '/dashboard',
    ariaLabel,
    username,
}: Props) {
    const signInUrl = new URL(identityAuthUrl('login', returnToPath))
    if (username) signInUrl.searchParams.set('username', username)

    return (
        <a href={signInUrl.toString()} className={className} aria-label={ariaLabel}>
            {children}
        </a>
    )
}

'use client'

import type { ReactNode } from 'react'
import { identityAuthUrl } from '@/utils/auth/identityRedirect'

type Props = {
    children: ReactNode
    className?: string
    returnToPath?: string
    ariaLabel?: string
}

export default function IdentitySignInLink({ children, className, returnToPath = '/dashboard', ariaLabel }: Props) {
    return <a href={identityAuthUrl('login', returnToPath)} className={className} aria-label={ariaLabel}>{children}</a>
}

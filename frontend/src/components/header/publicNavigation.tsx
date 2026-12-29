'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, MenuIcon, X } from 'lucide-react'
import { useMobileNavigation } from '@/components/layout/mobileNavigation'
import IdentitySignInLink from './identitySignInLink'
import { navigationGroups, type NavigationItem } from './publicNavigationData'

export function PublicDesktopNavigation() {
    return (
        <nav
            aria-label='Main navigation'
            className='mr-auto hidden items-center gap-3 xl:flex'
        >
            {navigationGroups.map((group) => <PublicDropdown key={group.label} {...group} />)}
            <Link className='text-sm font-semibold text-ui-muted hover:text-ui-text' href='/pricing'>Pricing</Link>
        </nav>
    )
}

function NavigationLinks({
    items,
    onNavigate,
}: {
    items: NavigationItem[];
    onNavigate?: () => void;
}) {
    return items.map((item) => {
        const Icon = item.icon
        return (
            <Link
                key={item.title}
                href={item.href}
                onClick={onNavigate}
                className='grid grid-cols-[2.5rem_1fr] gap-3 rounded-lg p-3 transition hover:bg-ui-raised'
            >
                <span className='grid h-10 w-10 place-items-center rounded-lg border border-ui-border bg-ui-raised text-ui-primary'>
                    <Icon className='h-4.5 w-4.5' />
                </span>
                <span className='grid min-w-0 gap-0.5'>
                    <span className='text-sm font-semibold text-ui-text'>
                        {item.title}
                    </span>
                    <span className='text-xs leading-5 text-ui-muted'>{item.detail}</span>
                </span>
            </Link>
        )
    })
}

function PublicDropdown(
    { label, items }: { label: string; items: NavigationItem[] },
) {
    return (
        <div className='group relative'>
            <button
                className={[
                    'inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-ui-muted',
                    'transition hover:bg-ui-raised hover:text-ui-text group-hover:bg-ui-raised',
                ].join(' ')}
                aria-haspopup='true'
            >
                {label}
                <ChevronDown className='h-4 w-4 text-ui-muted' />
            </button>
            <div
                className={[
                    'invisible pointer-events-none absolute left-0 top-10 z-10 h-3 w-92 group-hover:visible',
                    'group-hover:pointer-events-auto group-focus-within:visible',
                    'group-focus-within:pointer-events-auto',
                ].join(' ')}
                aria-hidden='true'
            />
            <div
                className={[
                    'invisible pointer-events-none absolute left-0 top-12 z-20 max-h-[calc(100dvh-6rem)] w-92',
                    'overflow-y-auto translate-y-1 rounded-lg border border-ui-border bg-ui-panel p-2 opacity-0',
                    'shadow-[0_22px_70px_var(--ui-shadow)] transition group-hover:visible',
                    'group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100',
                    'group-focus-within:visible group-focus-within:pointer-events-auto',
                    'group-focus-within:translate-y-0 group-focus-within:opacity-100',
                ].join(' ')}
            >
                <NavigationLinks items={items} />
            </div>
        </div>
    )
}

export function PublicMobileMenu(
    { token, pathname }: { token: boolean; pathname: string },
) {
    const [open, setOpen] = useState(false)
    const menuId = useId()
    const mobile = useMobileNavigation()

    return (
        <div
            className='relative xl:hidden'
            onKeyDown={(event) => {
                if (event.key === 'Escape' && open) {
                    setOpen(false)
                    event.currentTarget.querySelector('button')?.focus()
                }
            }}
        >
            <button
                type='button'
                onClick={() => setOpen((next) => !next)}
                className={[
                    'grid size-10 place-items-center rounded-lg border border-ui-border text-ui-muted',
                    'transition hover:bg-ui-raised hover:text-ui-text',
                ].join(' ')}
                aria-label={mobile.enabled
                    ? open ? 'Close site navigation' : 'Open site navigation'
                    : open
                        ? 'Close navigation'
                        : 'Open navigation'}
                aria-expanded={open}
                aria-controls={menuId}
            >
                {open ? <X className='h-5 w-5' /> : <MenuIcon className='h-5 w-5' />}
            </button>
            {open && (
                <nav
                    id={menuId}
                    aria-label='Mobile main navigation'
                    className={[
                        'fixed inset-x-3 top-20 z-30 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-lg border',
                        'border-ui-border bg-ui-panel p-2 shadow-[0_22px_70px_var(--ui-shadow)]',
                    ].join(' ')}
                >
                    {navigationGroups.map(({ label, items }) => (
                        <details key={label} name={menuId} className='group'>
                            <summary
                                className={[
                                    'flex min-h-11 cursor-pointer list-none items-center justify-between rounded-lg px-3 text-sm',
                                    'font-semibold text-ui-text hover:bg-ui-raised [&::-webkit-details-marker]:hidden',
                                ].join(' ')}
                            >
                                {label}
                                <ChevronDown className='h-4 w-4 text-ui-muted transition group-open:rotate-180' />
                            </summary>
                            <NavigationLinks
                                items={items}
                                onNavigate={() => setOpen(false)}
                            />
                        </details>
                    ))}
                    {[{ label: 'Pricing', href: token ? '/subscription' : '/pricing' }]
                        .map(
                            (item) => (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setOpen(false)}
                                    className={[
                                        'flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-ui-text transition',
                                        'hover:bg-ui-raised',
                                    ].join(' ')}
                                >
                                    {item.label}
                                </Link>
                            ),
                        )}
                    {token
                        ? (
                            <Link
                                href='/dashboard'
                                onClick={() => setOpen(false)}
                                className={[
                                    'flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-ui-text transition',
                                    'hover:bg-ui-raised',
                                ].join(' ')}
                            >
                                Dashboard
                            </Link>
                        )
                        : (
                            <IdentitySignInLink
                                returnToPath={pathname}
                                className={[
                                    'flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-ui-text transition',
                                    'hover:bg-ui-raised',
                                ].join(' ')}
                            >
                                Dashboard
                            </IdentitySignInLink>
                        )}
                </nav>
            )}
        </div>
    )
}

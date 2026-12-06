'use client'

import Link from 'next/link'
import { studioPagePath, type StudioPage } from '@/utils/studio'

type Props = { pages: StudioPage[]; pathname: string; selectedPage: number }
type StudioLink = { label: string; href: string; id?: number }

export default function StudioNavigation({ pages, pathname, selectedPage }: Props) {
    const pageLink = (title: string, fallback: string, label = title): StudioLink => {
        const page = pages.find(candidate => candidate.title.toLocaleLowerCase() === title.toLocaleLowerCase())
        return page ? { label, href: studioPagePath(page, pages), id: page.id } : { label, href: fallback }
    }
    const groups: { label: string; items: StudioLink[] }[] = [
        {
            label: 'Studio',
            items: [
                pageLink('Studio', '/studio'),
                pageLink('Ideas', '/studio/ideas'),
                pageLink('Features', '/studio/features'),
            ],
        },
        {
            label: 'Base',
            items: [pageLink('Buildings', '/studio/buildings'), pageLink('Characters', '/studio/characters'), { label: 'Decorations', href: '/studio/base/decorations' }],
        },
        { label: 'World', items: [{ label: 'Villages', href: '/studio/terrain/villages' }] },
    ]

    const linkClass = (href: string, id?: number) => {
        const selected = pathname === href || (href !== '/studio' && pathname.startsWith(`${href}/`)) || (href === '/studio' && pathname === '/studio' && (selectedPage === 1 || id === selectedPage))
        return `block rounded-md px-3 py-2 text-sm ${selected ? 'bg-ui-primary/10 font-semibold text-ui-primary' : 'text-ui-muted hover:bg-ui-canvas hover:text-ui-text'}`
    }

    return <nav aria-label='Studio pages' className='grid gap-4'>
        {groups.map(group => <section key={group.label} aria-label={group.label} className='grid gap-1'>
            <h2 className='px-3 pt-1 text-xs font-semibold uppercase tracking-wide text-ui-secondary'>{group.label}</h2>
            {group.items.map(item => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : undefined} className={linkClass(item.href, item.id)}>{item.label}</Link>)}
        </section>)}
    </nav>
}

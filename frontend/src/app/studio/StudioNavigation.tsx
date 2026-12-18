'use client'

import Link from 'next/link'
import { type StudioPage, studioPagePath } from '@/utils/studio'

type Props = { pages: StudioPage[]; pathname: string; selectedPage: number }
type StudioLink = { label: string; href: string; id?: number }

export function studioGroups(pages: StudioPage[]) {
    const pageLink = (
        title: string,
        fallback: string,
        label = title,
    ): StudioLink => {
        const page = pages.find(
            (candidate) =>
                candidate.title.toLocaleLowerCase() === title.toLocaleLowerCase(),
        )
        return page
            ? { label, href: studioPagePath(page, pages), id: page.id }
            : { label, href: fallback }
    }
    const groups: { label: string; items: StudioLink[] }[] = [
        {
            label: 'Overview',
            items: [
                pageLink('Studio', '/studio', 'Timeline'),
                pageLink('Ideas', '/studio/ideas'),
                pageLink('Features', '/studio/features'),
                { label: 'Music', href: '/studio/music' },
            ],
        },
        {
            label: 'Base',
            items: [
                pageLink('Buildings', '/studio/buildings'),
                pageLink('Characters', '/studio/characters'),
                { label: 'Decorations', href: '/studio/base/decorations' },
                { label: 'Pets', href: '/studio/base/pets' },
            ],
        },
        {
            label: 'Towns',
            items: [
                { label: 'Villages', href: '/studio/towns/villages' },
                { label: 'Buildings', href: '/studio/towns/buildings' },
                { label: 'Pets', href: '/studio/towns/pets' },
                { label: 'Animals', href: '/studio/towns/animals' },
                { label: 'Decorations', href: '/studio/towns/decorations' },
                { label: 'Plants', href: '/studio/towns/plants' },
            ],
        },
        {
            label: 'Enemy',
            items: [
                { label: 'Structures', href: '/studio/enemies/structures' },
                { label: 'Characters', href: '/studio/enemies/characters' },
                { label: 'Minions', href: '/studio/enemies/minions' },
            ],
        },
        {
            label: 'Terrain',
            items: [
                { label: 'Biomes', href: '/studio/terrain/biomes' },
                { label: 'Minerals', href: '/studio/terrain/minerals' },
                { label: 'Plants', href: '/studio/terrain/plants' },
            ],
        },
        {
            label: 'Weather',
            items: [
                { label: 'Clouds', href: '/studio/weather/clouds' },
                { label: 'Precipitation', href: '/studio/weather/precipitation' },
                { label: 'Thunderstorms', href: '/studio/weather/thunderstorms' },
                {
                    label: 'Tropical Cyclones',
                    href: '/studio/weather/tropical-cyclones',
                },
                { label: 'Severe Storms', href: '/studio/weather/severe-storms' },
            ],
        },
    ]

    return groups
}

export default function StudioNavigation(
    { pages, pathname, selectedPage }: Props,
) {
    const groups = studioGroups(pages)
    const linkClass = (href: string, id?: number) => {
        const selected = pathname === href ||
      (href !== '/studio' && pathname.startsWith(`${href}/`)) ||
      (href === '/studio' &&
        pathname === '/studio' &&
        (selectedPage === 1 || id === selectedPage))
        return `block rounded-md px-3 py-2 text-sm ${
            selected
                ? 'bg-ui-primary/10 font-semibold text-ui-primary'
                : 'text-ui-muted hover:bg-ui-canvas hover:text-ui-text'
        }`
    }

    return (
        <nav aria-label='Studio pages' className='grid gap-4'>
            {groups.map((group) => (
                <section
                    key={group.label}
                    aria-label={group.label}
                    className='grid gap-1'
                >
                    <h2 className='px-3 pt-1 text-xs font-semibold uppercase tracking-wide text-ui-secondary'>
                        {group.label}
                    </h2>
                    {group.items.map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            aria-current={pathname === item.href ? 'page' : undefined}
                            className={linkClass(item.href, item.id)}
                        >
                            {item.label}
                        </Link>
                    ))}
                </section>
            ))}
        </nav>
    )
}

import Link from 'next/link'
import { AskAboutResource } from '@/components/ai/AskAboutResource'
import { notFound } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { tools, relatedTools } from '@/utils/routes/toolCatalog'
import { buildRouteMetadata } from '../../seo'

type Props = { params: Promise<{ tool: string }> }

export function generateStaticParams() {
    return tools.map(item => ({ tool: item.slug }))
}

async function resolveTool({ params }: Props) {
    const { tool } = await params
    return tools.find(item => item.slug === tool) ?? notFound()
}

export async function generateMetadata(props: Props) {
    const item = await resolveTool(props)
    return buildRouteMetadata({ title: item.title, description: item.description, path: '/tools/' + item.slug })
}

export default async function ToolPage(props: Props) {
    const item = await resolveTool(props)
    return <main className='mx-auto max-w-3xl px-5 py-12 text-ui-text md:py-20'>
        <nav aria-label='Breadcrumb' className='flex gap-3 text-sm text-ui-muted'>
            <Link href='/tools' className='hover:underline'>All tools</Link> /
            <Link href={'/tools?area=' + item.area} className='hover:underline'>{item.area}</Link>
        </nav>
        <h1 className='mt-8 text-4xl font-medium tracking-tight md:text-5xl'>{item.title}</h1>
        <p className='mt-4 text-lg text-ui-muted'>{item.description}</p>
        <section className='my-7 rounded-xl border border-ui-border bg-ui-panel p-6'>
            <h2 className='font-semibold'>Try this</h2>
            <p className='mt-2 leading-7'>{item.example}</p>
            <div className='mt-4 flex flex-wrap items-center gap-2 text-sm text-ui-muted'>
                <AskAboutResource question={item.prompt} facts={{ tool: item.title }} />{item.prompt}
            </div>
        </section>
        <div className='flex flex-wrap items-center gap-4'>
            <Link prefetch={false} href={item.href} className='inline-flex items-center gap-2 rounded-lg bg-ui-text px-4 py-3 text-sm font-semibold text-ui-canvas'>
                Open {item.title} <ArrowRight size={16} aria-hidden />
            </Link>
            <span className='text-sm text-ui-muted'>{item.access === 'Public' ? 'Public entry' : item.access + ' required'}</span>
        </div>
        <h2 className='mb-4 mt-14 text-2xl font-medium'>Continue with</h2>
        {relatedTools(item).map(next => <Link key={next.slug} href={'/tools/' + next.slug}
            className='flex items-center justify-between gap-4 border-t border-ui-border py-4 hover:text-ui-primary'>
            <span><strong>{next.title}</strong><span className='mt-1 block text-sm text-ui-muted'>{next.description}</span></span>
            <ArrowRight size={18} aria-hidden />
        </Link>)}
    </main>
}

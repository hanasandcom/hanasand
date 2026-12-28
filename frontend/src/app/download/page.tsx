import { store } from './releaseStore'
import ReleasePublisher from './releasePublisher'
import DetailCard from './detailCard'
import { Download, History, Monitor, Terminal } from 'lucide-react'
import Link from 'next/link'
import config from '@/config'
import { buildRouteMetadata } from '../seo'
import Command from './command'
import InstallerSource from './installerSource'

export const metadata = buildRouteMetadata({
    title: 'Download Hanasand',
    description: 'Install Hanasand Desktop or the CLI for macOS, Windows and Linux. Browse release notes by platform.',
    path: '/download',
})

const systems = { macos: 'macOS', windows: 'Windows', linux: 'Linux' }
type Platform = keyof typeof systems
type Release = { version: string; released_at: string; notes: string }
type Manifest = Omit<Release, 'version'> & {
    latest_version: string
    download_url: string
    package_size: number | null
    sha256: string | null
}

async function fetchRelease<T>(path: string): Promise<T | null> {
    try {
        const response = await fetch(config.url.api + path, {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
        })
        return response.ok ? await response.json() : null
    } catch {
        return null
    }
}

function ReleaseDate({ date }: { date: string }) {
    if (!date || !Number.isFinite(Date.parse(date))) return null
    return (
        <time dateTime={date} className='text-sm text-ui-muted'>
            {new Date(date).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' })}
        </time>
    )
}

export default async function DownloadPage({
    searchParams,
}: { searchParams: Promise<{ platform?: string }> }) {
    const choice = (await searchParams).platform
    const platform: Platform = choice === 'windows' || choice === 'linux' ? choice : 'macos'
    const [latest, history, cli] = await Promise.all([
        fetchRelease<Manifest>(`/app?platform=${platform}&version=0.0.0`),
        fetchRelease<Release[]>(`/app/history?platform=${platform}`),
        store.latest().catch(() => null),
    ])
    const previous = Array.isArray(history)
        ? history.filter(item => item.version !== latest?.latest_version)
        : null
    const windows = platform === 'windows'
    const script = windows ? 'https://hanasand.com/install.ps1' : 'https://hanasand.com/install.sh'
    const command = windows ? `irm ${script} | iex` : `curl -fsSL ${script} | sh`

    return (
        <main className='min-h-app-viewport bg-ui-canvas text-ui-text'>
            <div className='mx-auto max-w-4xl px-4 py-10 md:px-8 md:py-16'>
                <h1 className='text-3xl font-semibold md:text-4xl'>Downloads</h1>
                <nav aria-label='Operating system' className='mt-8 flex gap-5 border-b border-ui-border sm:gap-8'>
                    {Object.entries(systems).map(([key, label]) => (
                        <Link key={key} href={`/download?platform=${key}`} scroll={false}
                            aria-current={key === platform ? 'page' : undefined}
                            className={`border-b-2 px-1 py-3 font-medium ${key === platform
                                ? 'border-ui-primary text-ui-primary'
                                : 'border-transparent text-ui-muted hover:text-ui-text'}`}>
                            {label}
                        </Link>
                    ))}
                </nav>
                <section className='mt-6 rounded-xl border border-ui-border bg-ui-panel p-5 md:p-5'>
                    <div className='flex flex-wrap items-center justify-between gap-5'>
                        <div>
                            <h2 className='flex items-center gap-3 text-xl font-semibold'>
                                <Monitor aria-hidden size={22} /> Hanasand Desktop
                            </h2>
                            {latest && (
                                <div className='mt-2 flex flex-wrap items-center gap-4 text-sm'>
                                    <strong>v{latest.latest_version}</strong>
                                    <ReleaseDate date={latest.released_at} />
                                    {latest.package_size && <span className='text-ui-muted'>{(latest.package_size / 1e6).toFixed(1)} MB</span>}
                                </div>
                            )}
                        </div>
                        {latest?.sha256 && latest.download_url?.startsWith('https://') ? (
                            <a href={latest.download_url} className='inline-flex items-center gap-2 rounded-lg bg-ui-text px-4 py-3 text-sm font-semibold text-ui-canvas hover:opacity-90'>
                                <Download size={18} aria-hidden /> Download for {systems[platform]}
                            </a>
                        ) : <p className='text-sm text-ui-muted'>The {systems[platform]} download is unavailable.</p>}
                    </div>
                    {latest?.notes && (
                        <DetailCard kind='notes' label='Release notes'>
                            <p className='whitespace-pre-line'>{latest.notes}</p>
                        </DetailCard>
                    )}
                    {latest?.sha256 && (
                        <DetailCard kind='checksum' label='SHA-256 checksum'>
                            <code className='block select-all break-all'>{latest.sha256}</code>
                        </DetailCard>
                    )}
                </section>
                <section className='mt-5 rounded-xl border border-ui-border bg-ui-panel p-5 md:p-5'>
                    <h2 className='flex items-center gap-3 text-xl font-semibold'>
                        <Terminal aria-hidden size={22} /> Hanasand CLI {cli?.version}
                    </h2>
                    <p className='mt-2 text-sm text-ui-muted'>{windows ? 'PowerShell' : 'Terminal'}</p>
                    <Command key={command} command={command} />
                    {platform === 'linux' && (
                        <DetailCard kind='nix' label='Minimal NixOS installation'>
                            <p className='mt-3 text-ui-muted'>Bash or Zsh · x86-64 and ARM64. Desktop requires x86-64 Debian or Ubuntu.</p>
                            <Command command={'sh "$(nix-prefetch-url --print-path https://hanasand.com/install.sh | tail -n 1)" && export PATH="$HOME/.local/bin:$PATH"'} />
                            <p className='mt-3 text-sm text-ui-muted'>Home Manager · <code>home.sessionPath = [ &quot;$HOME/.local/bin&quot; ];</code></p>
                        </DetailCard>
                    )}
                    <InstallerSource key={script} windows={windows} />
                    {cli && <DetailCard kind='version' label='CLI release history'>
                        <ul className='max-h-80 space-y-3 overflow-auto'>
                            {cli.history.map(([version, note]) => <li key={version}>
                                <strong className='mr-2'>{version}</strong>{note}
                            </li>)}
                        </ul>
                    </DetailCard>}
                    <ReleasePublisher />
                </section>
                <section className='mt-10'>
                    <h2 className='mb-4 flex items-center gap-3 text-xl font-semibold'><History aria-hidden size={22} /> {systems[platform]} release history</h2>
                    {previous?.length ? previous.map(item => (
                        <DetailCard key={item.version} kind='version' label={<>
                            <strong>v{item.version}</strong>
                            <ReleaseDate date={item.released_at} />
                        </>}>
                            <p className='whitespace-pre-line'>{item.notes}</p>
                        </DetailCard>
                    )) : <p className='text-ui-muted'>{previous ? 'No earlier releases.' : 'Release history is unavailable.'}</p>}
                </section>
            </div>
        </main>
    )
}

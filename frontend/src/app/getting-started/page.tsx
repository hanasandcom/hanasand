import Link from 'next/link'
import { buildRouteMetadata } from '../seo'
import styles from '../intelligence/report.module.css'

export const metadata = buildRouteMetadata({
    title: 'Get started with Hanasand',
    description: 'Explore public intelligence, investigate a sample alert or set up monitoring for your organization.',
    path: '/getting-started',
})

const tasks = [
    ['Deploy an application', 'Connect a repository, test a private deployment and choose when to publish it.', '/applications?new=1', 'Start deploying'],
    ['Investigate an alert', 'Follow a supplier alert through logs, evidence and a decision. The demo uses fictional data and needs no account.', '/demo', 'Open demo'],
    ['Explore public claims', 'Compare recent claims by actor and country. Select a name to see related records.', '/intelligence', 'Explore claims'],
    ['Monitor a company', 'Sign in, choose an organization and add a company or domain. Confirm that it appears on your watchlist.', '/automation?setup=dwm', 'Set up monitoring'],
    ['Connect your application', 'Create an organization key and run the example request. Check the response before connecting your own application.', '/developers#api-access', 'Make a request'],
    ['Brief your team', 'Compare recent findings with the previous period and save a copy for your next review.', '/executive-reports', 'Create a report'],
    ['Choose a plan', 'Compare included seats, usage and billing options for your team.', '/pricing', 'Compare plans'],
]
export default function GettingStarted() {
    return <main className={styles.report}>
        <Link href='/'>Hanasand</Link> / Get started
        <h1>What would you like to do?</h1>
        <p>Already signed in? <Link href='/setup'>Check your workspace</Link> or{' '}
            <Link href='/activation'>verify organization monitoring</Link>.</p>
        <div className={styles.grid}>{tasks.map(([title, detail, path, action]) =>
            <section key={path}><h2>{title}</h2><p>{detail}</p><Link href={path}>{action} →</Link></section>)}</div>
        <nav><Link href='/notifications'>Notifications</Link><Link href='/integrations'>Integrations</Link>
            <Link href='/organizations'>Manage organizations</Link><Link href='/support'>Get help</Link></nav>
    </main>
}

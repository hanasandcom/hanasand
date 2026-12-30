import TaskGuides from '@/app/help/taskGuides'
import { activeOrganizationId } from '@/utils/organizations/serverWorkspace'
import Personal from './personal'
import Link from 'next/link'
import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { NextRequest } from 'next/server'
import { proxyOrganizationApiRequest } from '@/app/api/organizations/_organizationApiProxy'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { Radio } from 'lucide-react'
import getStatus from '@/utils/status/getStatus'
import tokenIsValid from '@/utils/proxy/tokenIsValid'
import { toPublicServiceStatus } from '@/utils/status/publicStatus'
import { DashboardPage, DashboardPanel } from 'hanasand/dashboard'
import DwmOverviewPanel, { OpenCasesMetric } from './overviewPanel'
import { loadOpenCases, loadOverview } from './loadOverview'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
    title: 'Overview',
    description: 'A focused view of monitoring, alerts, cases, and service health that matter now.',
}

export default async function Page({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
    const sessionCookies = await cookies()
    const token = sessionCookies.get('access_token')?.value
    const id = sessionCookies.get('id')?.value

    if (!token) {
        redirect('/logout?path=/login%3Fpath%3D/dashboard%26expired=true')
    }

    const params = searchParams ? await searchParams : {}
    const organizationId = await activeOrganizationId()
    const accessDenied = params.notAllowed === 'true'
    const membership = accessDenied ? await organizationMembership() : null
    const notice = membership === 'none'
        ? { title: 'Create an organization', description: 'Create an organization to set up your workspace and manage access.', action: 'Create organization', href: '/organizations#org-create-primary' }
        : membership === 'member'
            ? { title: 'You don’t have access to this page.', description: 'If you need access, contact your administrator.', action: 'View organizations', href: '/organizations' }
            : { title: 'We couldn’t check your organization access.', description: 'Try again, or open your organizations to check your membership.', action: 'View organizations', href: '/organizations' }

    const openCases = loadOpenCases(sessionCookies.toString(), organizationId)
    const overview = loadOverview(sessionCookies.toString(), organizationId)
    return (
        <DashboardPage>
            {accessDenied ? (
                <div role='alert'>
                    <DashboardPanel className='border-ui-warning/40 bg-ui-warning/10 p-4'>
                        <div className='flex flex-wrap items-start justify-between gap-4'>
                            <div>
                                <h2 className='text-base font-semibold text-ui-text'>{notice.title}</h2>
                                <p className='mt-1 max-w-2xl text-sm leading-6 text-ui-muted'>
                                    {notice.description}
                                </p>
                            </div>
                            <Link href={notice.href} className='inline-flex h-9 items-center rounded-md border border-ui-border bg-ui-panel px-3 text-sm font-semibold text-ui-text transition hover:border-ui-primary'>
                                {notice.action}
                            </Link>
                        </div>
                    </DashboardPanel>
                </div>
            ) : null}

            {!accessDenied && <Suspense fallback={<div role='status' className='py-6 text-sm text-ui-muted'>Loading resources…</div>}>
                <Personal overview={overview} openCases={openCases} />
            </Suspense>}

            <Suspense fallback={<div className='min-h-40 rounded-lg border border-ui-border bg-ui-panel' aria-hidden='true' />}>
                <OverviewContent overview={overview} openCases={openCases} organizationId={organizationId} />
            </Suspense>

            {!accessDenied && <TaskGuides dashboard hasOrganization={Boolean(organizationId)} />}

            <Suspense fallback={null}>
                <AuthorizedServiceHealth token={token} id={id || ''} impersonationToken={sessionCookies.get('impersonation_token')?.value} />
            </Suspense>
        </DashboardPage>
    )
}

async function OverviewContent({ overview, openCases, organizationId }: {
    overview: ReturnType<typeof loadOverview>
    openCases: ReturnType<typeof loadOpenCases>
    organizationId?: string
}) {
    const state = await overview
    return <DwmOverviewPanel organizationId={organizationId} state={state} openCases={<Suspense fallback={<OpenCasesMetric count={null} loading />}><OpenCasesCount result={openCases} /></Suspense>} />
}

async function OpenCasesCount({ result }: { result: Promise<number | null> }) {
    return <OpenCasesMetric count={await result} />
}

async function organizationMembership(): Promise<'member' | 'none' | 'unavailable'> {
    const response = await proxyOrganizationApiRequest(new NextRequest('http://localhost/api/organizations'), '/organizations', { method: 'GET' })
    if (!response.ok) return 'unavailable'
    const payload = await response.json() as { organizations?: unknown }
    if (!Array.isArray(payload.organizations)) return 'unavailable'
    return payload.organizations.length ? 'member' : 'none'
}

async function AuthorizedServiceHealth({ token, id, impersonationToken }: { token: string, id: string, impersonationToken?: string }) {
    if (!id) return null
    const session = await tokenIsValid(token, id, impersonationToken)
    if (!session.valid || session.canViewInternalPages !== true) return null
    return <Suspense fallback={<div role='status'><DashboardPanel className='p-4'>Checking service health…</DashboardPanel></div>}>
        <ServiceHealth />
    </Suspense>
}

async function ServiceHealth() {
    const status = await getStatus({ summary: true })
    if (!status.generated_at) return <DashboardPanel className='p-4'><p className='text-sm text-ui-muted'>Service health is temporarily unavailable.</p><Link href='/status' className='text-xs font-semibold text-ui-primary hover:underline'>View status</Link></DashboardPanel>
    const serviceIssues = toPublicServiceStatus(status).checks.filter(check => check.status !== 'up')
    if (!serviceIssues.length) return null
    return (
        <div className='grid gap-3'>
            <DashboardPanel className='border-ui-border bg-ui-panel p-4'>
                <div className='flex items-center justify-between gap-3'>
                    <div>
                        <h2 className='text-base font-semibold text-ui-text'>Service health</h2>
                        <p className='mt-1 text-sm text-ui-muted'>{serviceIssues.length} check{serviceIssues.length === 1 ? '' : 's'} need attention.</p>
                    </div>
                    <div className='flex items-center gap-3'>
                        <Radio className='h-4 w-4 text-ui-warning' />
                        <Link href='/status' className='text-xs font-semibold text-ui-primary hover:underline'>View status</Link>
                    </div>
                </div>
                <div className='mt-3 space-y-2'>
                    {serviceIssues.slice(0, 6).map((check) => (
                        <div key={`${check.service}-${check.check_name}`} className='flex items-center justify-between rounded-lg border border-ui-border bg-ui-canvas px-3 py-2 text-sm'>
                            <div>
                                <div className='font-medium text-ui-text'>{check.check_name}</div>
                                <div className='text-ui-muted'>{check.service}</div>
                            </div>
                            <div className='text-right'>
                                <div className='font-semibold text-ui-text'>{check.latency_ms}ms</div>
                                <div className={`text-xs ${check.status === 'up' ? 'text-ui-success' : check.status === 'degraded' ? 'text-ui-warning' : 'text-ui-text'}`}>
                                    {check.status}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </DashboardPanel>
        </div>
    )
}

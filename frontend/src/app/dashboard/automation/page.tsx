import { investigationDomain } from '@/components/ti/investigation'
import { DashboardPage } from 'hanasand/dashboard'
import AutomationsClient from './simplePageClient'
import { loadAutomations } from '@/utils/automations/server'
import type { Metadata } from 'next'

export const metadata: Metadata = {
    title: 'Automation',
    description: 'Configure monitoring jobs and alert destinations.',
}

export default async function Page({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
    const [params, initial] = await Promise.all([searchParams, loadAutomations()])
    const setup = Array.isArray(params?.setup) ? params.setup[0] : params?.setup
    const domain = setup === 'health' ? investigationDomain(params?.domain) : ''
    return <DashboardPage><AutomationsClient key={domain || setup} initialDomain={domain} initial={initial} setup={setup === 'dwm' ? 'dwm' : undefined} /></DashboardPage>
}

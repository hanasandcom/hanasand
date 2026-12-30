import ControlCenter from './controlCenter'
import { investigationDomain } from '@/components/ti/investigation'
import { DashboardPage } from 'hanasand/dashboard'
import MonitoringSetup from './MonitoringSetup'
import AutomationsClient from './simplePageClient'
import { loadAutomations } from '@/utils/automations/server'
import type { Metadata } from 'next'

export const metadata: Metadata = {
    title: 'Automation',
    description: 'Configure monitoring jobs and alert destinations.',
}

export default async function Page({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
    const params = await searchParams
    const setup = Array.isArray(params?.setup) ? params.setup[0] : params?.setup
    if (setup === 'dwm') return <DashboardPage><MonitoringSetup /></DashboardPage>
    const initial = await loadAutomations()
    const domain = setup === 'health' || setup === 'sandbox' || setup === 'browser' ? investigationDomain(params?.domain) : ''
    return <DashboardPage>
        {!setup && <ControlCenter />}
        <AutomationsClient key={setup+'-'+domain} setup={setup === 'sandbox' || setup === 'browser' ? setup : undefined}
            initialDomain={domain} initial={initial} />
    </DashboardPage>
}

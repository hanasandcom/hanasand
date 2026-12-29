import ContainerHostPlans from '@/components/vms/containerHostPlans'
import { DashboardPage } from 'hanasand/dashboard'
import { commercialAccessPlans } from '@/utils/commercialAccess'
import CommercialPlanCard from '@/components/commercialAccess/commercialPlanCard'
import SubscriptionStatus from './subscriptionStatus'

export const dynamic = 'force-dynamic'

export default function SubscriptionPage() {
    return (
        <DashboardPage>
            <SubscriptionStatus />

            <details open={false} id='billing-options'>
                <summary className='cursor-pointer py-4'>Individual add-ons</summary>
                <section className='grid gap-3 md:grid-cols-2' aria-label='Available plans'>
                    {commercialAccessPlans.map(plan => <CommercialPlanCard key={plan.id} plan={plan} surface='dashboard' />)}
                </section>
            </details>
            <ContainerHostPlans />

            <p className='text-center text-xs text-ui-muted'>Payments and subscription changes are handled securely by Stripe.</p>
        </DashboardPage>
    )
}

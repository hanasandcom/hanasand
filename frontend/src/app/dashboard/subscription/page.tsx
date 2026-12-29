import ContainerHostPlans from '@/components/vms/containerHostPlans'
import { DashboardPage } from 'hanasand/dashboard'
import { commercialAccessPlans } from '@/utils/commercialAccess'
import CommercialPlanCard from '@/components/commercialAccess/commercialPlanCard'
import SubscriptionStatus from './subscriptionStatus'

export const dynamic = 'force-dynamic'

export default function SubscriptionPage() {
    return (
        <DashboardPage>
            <SubscriptionStatus>
                <details className='border-t border-ui-border' id='billing-options'>
                    <summary className='cursor-pointer list-none py-4 text-sm text-ui-muted'>Individual add-ons ＋</summary>
                    <section className='grid gap-3' aria-label='Available plans'>
                        {commercialAccessPlans.map(plan => <CommercialPlanCard key={plan.id} plan={plan} surface='dashboard' />)}
                    </section>
                    <p className="py-3 text-xs text-ui-muted">Payments and subscription changes are handled securely by Stripe.</p>
                </details>
                <details className='border-t border-ui-border'>
                    <summary className='cursor-pointer list-none py-4 text-sm text-ui-muted'>Container failover ＋</summary>
                    <ContainerHostPlans />
                </details>
            </SubscriptionStatus>
        </DashboardPage>
    )
}

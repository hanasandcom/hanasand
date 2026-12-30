import { createRoot } from 'react-dom/client'
import { BillingControls } from '../../src/app/dashboard/subscription/billingControls'

createRoot(document.getElementById('root')!).render(
    <BillingControls data={{ quotas: [], history: [], spend: { recurring: 99, pending: 20, unknown: false } }}
        refresh={() => { document.title = 'Reload requested' }} />
)

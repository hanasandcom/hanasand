import { CalendarClock, Trash2 } from 'lucide-react'
import AccountDate from './accountDate'
import type { ServiceAccount } from './serviceAccountTypes'

export default function RevokedServiceAccounts({ accounts }: { accounts: ServiceAccount[] }) {
    if (!accounts.length) return null
    return <section aria-labelledby='revoked-service-accounts-title' className='grid gap-3'>
        <h2 id='revoked-service-accounts-title' className='text-base font-semibold'>Revoked accounts</h2>
        <ul className='divide-y divide-ui-border rounded-xl border border-ui-border'>
            {accounts.map(account => <li key={account.id} className='flex flex-wrap items-center justify-between gap-3 px-3 py-3 text-sm'>
                <span className='font-medium'>{account.name}</span>
                <span className='inline-flex items-center gap-2 text-ui-muted'>
                    <Trash2 className='h-4 w-4 text-ui-muted' aria-hidden='true' />
                    {account.deletion_scheduled_at
                        ? <>
                            Deletion scheduled
                            <CalendarClock className='ml-1 h-4 w-4' aria-hidden='true' />
                            <AccountDate value={account.deletion_scheduled_at} compact />
                        </>
                        : <>Revoked <AccountDate value={account.deactivated_at} empty='Date unavailable' compact /></>}
                </span>
            </li>)}
        </ul>
    </section>
}

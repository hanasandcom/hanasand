'use client'

import type { ServiceAccount } from './serviceAccountTypes'
import AccountDate from './accountDate'
import DeleteAccountButton from './deleteAccountButton'
import EditServiceAccountButton from './editServiceAccountButton'
import RotateServiceAccountKeyButton from './rotateServiceAccountKeyButton'
import ServiceAccountDescription from './serviceAccountDescription'

type Props = {
    accounts: ServiceAccount[]
    onRotate: (account: ServiceAccount, keyName: string, keyId: string) => Promise<void>
    onSave: (account: ServiceAccount, details: { name: string, description: string }) => Promise<void>
    onDelete: (account: ServiceAccount) => Promise<void>
}

export default function ServiceAccountTable({ accounts, onRotate, onSave, onDelete }: Props) {
    return <div className='overflow-x-auto'>
        <table className='w-full text-left text-sm'>
            <thead><tr>
                <th className='p-2'>Name</th>
                <th className='p-2'>Description</th>
                <th className='p-2'>Tokens and endpoints</th>
                <th className='p-2'>Created</th>
                <th className='p-2'>Last used</th>
                <th className='p-2'><span className='sr-only'>Actions</span></th>
            </tr></thead>
            <tbody>{accounts.map(account => {
                // Rotated/revoked keys remain in storage for audit and usage history.
                // They are not current credentials, so don't repeat their endpoint
                // scopes in the active service-account list.
                const activeKeys = account.keys.filter(key => key.enabled)
                const lastUsed = account.keys.map(key => key.lastUsedAt)
                    .filter((value): value is string => Boolean(value)).sort().at(-1)
                return <tr key={account.id} className='border-t border-ui-border'>
                    <td className='p-2'>{account.name}</td>
                    <td className='p-2'><ServiceAccountDescription name={account.name} description={account.description || ''} /></td>
                    <td className='p-2'>{activeKeys.map(key => <div key={key.id} className='mb-2 last:mb-0'>
                        <div className='flex items-center gap-1'>
                            <span className='min-w-0 truncate font-medium'>{key.name}</span>
                            {key.enabled && <RotateServiceAccountKeyButton
                                name={key.name}
                                onRotate={() => onRotate(account, key.name, key.id)}
                            />}
                        </div>
                        {key.scopes.filter(scope => scope.route !== '/api/service-accounts/self').map(scope => <div
                            key={`${scope.method} ${scope.route}`}
                        >
                            <code className='text-xs'>{scope.method} {scope.route}</code>
                        </div>)}
                    </div>)}</td>
                    <td className='whitespace-nowrap p-2'><AccountDate value={account.created_at} compact /></td>
                    <td className='whitespace-nowrap p-2'><AccountDate value={lastUsed} empty='Never' compact /></td>
                    <td className='p-2'><div className='flex items-center justify-end gap-1'>
                        <EditServiceAccountButton
                            name={account.name}
                            description={account.description || ''}
                            onSave={details => onSave(account, details)}
                        />
                        <DeleteAccountButton alwaysConfirm name={account.name} onDelete={() => onDelete(account)} />
                    </div></td>
                </tr>
            })}</tbody>
        </table>
    </div>
}

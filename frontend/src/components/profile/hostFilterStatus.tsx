'use client'

import { useRouter } from 'next/navigation'

export default function HostFilterStatus({ host, clearFilter }: { host: string, clearFilter: () => void }) {
    const router = useRouter()
    return <p role='status' className='flex flex-wrap items-center gap-2 text-sm text-ui-muted'>
        Filtering virtual machines on <strong className='text-ui-text'>{host}</strong>.
        <button type='button' className='font-semibold text-ui-primary hover:underline'
            onClick={() => { clearFilter(); router.replace('/vms') }}>Clear host filter</button>
    </p>
}

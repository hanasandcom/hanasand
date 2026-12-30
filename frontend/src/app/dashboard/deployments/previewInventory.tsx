import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useState } from 'react'
import deleteVM from '@/utils/vms/fetch/deleteVM'
import type { Services } from './data'
import { isPreview } from './previewVm'

export default function PreviewInventory({ targets }: Pick<Services,'targets'>) {
    const [pending,setPending] = useState(false)
    const [notice,setNotice] = useState('')
    const router = useRouter()
    const previews = targets?.filter(target=>target.personal && isPreview(target.name)) || []
    if (!previews.length && !notice) return null
    async function remove(name: string) {
        const confirmation = window.prompt('Stop this preview and schedule its disk for deletion in 14 days. Type '+name+' to confirm.')
        if (pending || confirmation!==name) return
        setPending(true)
        try {
            const result = await deleteVM(name,confirmation,true)
            setNotice(result.message)
            router.refresh()
        } finally {setPending(false)}
    }
    return <section className='grid gap-2 text-xs text-ui-muted'>
        <h2>Preview machines</h2>
        {previews.map(vm=><div className='flex flex-wrap items-center gap-3' key={vm.name}>
            <Link href={'/vms/'+vm.name} className='font-mono text-ui-text'>{vm.name} ↗</Link>
            <span>{vm.status}</span>
            <button type='button' className='ml-auto rounded-lg bg-ui-panel px-3 py-2 text-ui-text'
                disabled={pending || vm.status==='provisioning'} onClick={()=>void remove(vm.name)}>End preview</button>
        </div>)}
        <p role='status'>{notice}</p>
    </section>
}

import { ArrowUpRight } from 'lucide-react'

export default function Investigate({ service }: {service?: string}) {
    const detail = 'Slow responses on '+(service || 'my site')+'. Check request latency and compare timings after an approved fix.'
    return <button type='button' className='inline-flex items-center gap-1 rounded-lg bg-ui-raised px-3 py-2 text-sm hover:bg-ui-text/10'
        onClick={()=>window.dispatchEvent(new CustomEvent('hanasand:investigate',{detail}))}>
        Investigate latency <ArrowUpRight size={15}/>
    </button>
}

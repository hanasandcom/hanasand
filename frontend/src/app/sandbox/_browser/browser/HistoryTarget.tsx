import { useEffect, useRef } from 'react'
import { historyParts } from './historyLabel'

export function HistoryTarget({target}: {target: string}) {
    const {domain,prefix,path} = historyParts(target)
    const ref = useRef<HTMLSpanElement>(null)
    useEffect(() => {
        const box = ref.current
        const line = box?.querySelector('span')
        const label = box?.querySelector('bdi')
        if (!box || !line || !label) return
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
        let animation: Animation | undefined
        function measure() {
            if (!box || !line || !label) return
            animation?.cancel()
            const distance = line.offsetWidth - 2 * parseFloat(line.style.paddingInline || '0') - box.clientWidth
            box.style.maskImage = distance > 1 ? 'linear-gradient(to right, transparent, black 10px, black calc(100% - 10px), transparent)' : ''
            const inset = distance > 1 ? 10 : 0
            line.style.paddingInline = inset + 'px'
            const first = Math.max(0, label.offsetLeft + label.offsetWidth - box.clientWidth + inset)
            const last = Math.min(distance + inset * 2, label.offsetLeft - inset)
            const from = Math.max(0,Math.min(first,last))
            const to = Math.min(distance + inset * 2,Math.max(first,last))
            const start = 'translateX(-' + from + 'px)'
            const end = 'translateX(-' + to + 'px)'
            line.style.transform = start
            if (to - from <= 1 || reduced.matches) return
            animation = line.animate([
                {transform:start}, {transform:start,offset:0.12},
                {transform:end,offset:0.88}, {transform:end},
            ], {duration:Math.max(4500,(to-from)*45),iterations:Infinity,direction:'alternate'})
        }
        const observer = new ResizeObserver(measure)
        observer.observe(box)
        observer.observe(line)
        reduced.addEventListener('change',measure)
        return () => {
            observer.disconnect()
            animation?.cancel()
            reduced.removeEventListener('change',measure)
        }
    },[target])
    return <span ref={ref} title={target} dir='ltr' className='block min-w-0 overflow-hidden whitespace-nowrap text-left text-sm'>
        <span className='relative inline-block w-max align-middle text-ui-text/55'>{prefix}<bdi className='text-ui-text'>{domain}</bdi>{path}</span>
    </span>
}

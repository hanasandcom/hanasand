import { useEffect, useRef } from 'react'
import { historyParts } from './historyLabel'

function ScrollingText({text, reverse = false}: {text: string; reverse?: boolean}) {
    const ref = useRef<HTMLSpanElement>(null)
    useEffect(() => {
        const box = ref.current
        const line = box?.firstElementChild
        if (!box || !line) return
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
        let animation: Animation | undefined
        function measure() {
            if (!box || !line) return
            animation?.cancel()
            const distance = line.scrollWidth - box.clientWidth
            box.style.maskImage = distance > 1 ? 'linear-gradient(to right, transparent, black min(12px,20%), black max(80%,100% - 12px), transparent)' : ''
            if (distance <= 1 || reduced.matches) return
            const start = 'translateX(0)'
            const end = 'translateX(-' + distance + 'px)'
            animation = line.animate([
                {transform:start}, {transform:start,offset:0.12},
                {transform:end,offset:0.88}, {transform:end},
            ], {duration:Math.max(4500,distance*45),iterations:Infinity,direction:reverse?'alternate-reverse':'alternate'})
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
    },[text,reverse])
    if (!text) return null
    return <span ref={ref} className='min-w-0 overflow-hidden whitespace-pre text-ui-muted'><span className='inline-block w-max'>{text}</span></span>
}

export function HistoryTarget({target}: {target: string}) {
    const {domain,prefix,path} = historyParts(target)
    const long = domain.length > 36 && domain.endsWith('.onion')
    return <span title={target} dir='ltr' className='flex min-w-0 items-baseline text-left text-sm'>
        {prefix && <ScrollingText text={prefix} reverse />}
        <bdi style={{color:'color-mix(in srgb, var(--ui-text) 55%, #3784ea)'}} className='max-w-full shrink-0 font-medium [overflow-wrap:anywhere]'>{long ? domain.slice(0,8)+'…'+domain.slice(-12) : domain}</bdi>
        {(long || path) && <ScrollingText text={long ? ' · '+domain+path : path}/>}
    </span>
}

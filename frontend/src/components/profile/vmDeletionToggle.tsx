import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

export default function VmDeletionToggle({ count, visible, toggle }: { count: number, visible: boolean, toggle: () => void }) {
    const label = `${count} scheduled for deletion`
    const [length, setLength] = useState(label.length)
    useEffect(() => {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        let remaining = label.length
        setLength(remaining)
        let timer = window.setTimeout(function erase() {
            remaining = reduced ? 0 : remaining - 1
            setLength(remaining)
            if (remaining) timer = window.setTimeout(erase, 50)
        }, 2800)
        return () => window.clearTimeout(timer)
    }, [label])

    return <button type='button' aria-pressed={visible} onClick={toggle}
        aria-label={`${count} virtual machines scheduled for deletion, ${visible ? 'visible' : 'hidden'}`}
        title={`${visible ? 'Hide' : 'Show'} scheduled deletions (${count})`}
        className={'inline-flex h-9 min-w-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full border '
            + 'text-xs font-medium text-ui-danger transition-colors hover:bg-ui-danger/20 focus-visible:outline-ui-danger '
            + (visible ? 'border-ui-danger/70 bg-ui-danger/15' : 'border-ui-danger/35 bg-ui-danger/10')}>
        {length > 0 && <span aria-hidden className='pl-2.5'>{label.slice(0, length)}</span>}
        <Trash2 aria-hidden className='mx-2 size-4' />
    </button>
}

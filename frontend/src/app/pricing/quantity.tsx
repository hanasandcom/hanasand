import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'

type Props = { label: string, value: number, min: number, max: number, step: number, change: (value: number) => void }

export default function Quantity({ label, value, min, max, step, change }: Props) {
    const [draft, setDraft] = useState<string | null>(null)
    function adjust(delta: number) {
        setDraft(null)
        change(Math.min(max, Math.max(min, value + delta)))
    }
    const button = 'grid h-6 w-8 place-items-center rounded text-ui-muted hover:bg-ui-raised hover:text-ui-text disabled:opacity-30'
    return (
        <div className='flex shrink-0 items-center rounded-lg focus-within:bg-ui-panel'>
            <input type='text' inputMode='numeric' role='spinbutton' aria-label={label}
                aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
                value={draft ?? value} onFocus={event => event.currentTarget.select()}
                onBlur={() => setDraft(null)}
                onChange={event => {
                    const raw = event.target.value
                    if (!/^\d*$/.test(raw)) return
                    const next = Math.min(max, Number(raw))
                    setDraft(raw ? String(next) : '')
                    if (raw && next >= min) change(next)
                }}
                onKeyDown={event => {
                    if (event.key === 'Enter') {
                        event.preventDefault()
                        event.currentTarget.blur()
                    }
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                    event.preventDefault()
                    adjust(event.key === 'ArrowUp' ? step : -step)
                }}
                className='h-10 w-12 rounded border-0 bg-transparent p-0 text-right text-base font-medium tabular-nums focus-visible:outline-ui-danger' />
            <div>
                <button type='button' aria-label={'Increase ' + label} disabled={value >= max} className={button} onClick={() => adjust(step)}>
                    <ChevronUp size={14} aria-hidden />
                </button>
                <button type='button' aria-label={'Decrease ' + label} disabled={value <= min} className={button} onClick={() => adjust(-step)}>
                    <ChevronDown size={14} aria-hidden />
                </button>
            </div>
        </div>
    )
}

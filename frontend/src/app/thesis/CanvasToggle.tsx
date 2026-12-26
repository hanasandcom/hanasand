import { Images } from 'lucide-react'
import { sheetButton } from './sheetEditorStyles'

export default function CanvasToggle({ active, toggle, compact = false }: {
    active: boolean
    toggle: () => void
    compact?: boolean
}) {
    const label = active ? 'Return to sheet editor' : 'Edit page with images and timelines'
    return <button type='button' className={sheetButton + ' w-fit'} aria-label={label}
        aria-pressed={active} title={label} onClick={toggle}>
        {compact ? <Images size={17} /> : label}
    </button>
}

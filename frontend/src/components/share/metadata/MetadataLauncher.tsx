import { Info } from 'lucide-react'

export default function MetadataLauncher({ participants, onOpen }: { participants: number, onOpen(): void }) {
    return (
        <button type='button' aria-label='Open share metadata' title={participants ? `Workspace info · ${participants} live` : 'Workspace info'} onClick={onOpen}>
            <Info />
        </button>
    )
}

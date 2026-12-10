type Props = {
    artwork: boolean
    showArtwork: boolean
    onShowArtwork: (value: boolean) => void
}

export default function BuildingPreviewTypeToggle({ artwork, showArtwork, onShowArtwork }: Props) {
    if (!artwork) return null
    return (
        <div
            role='group'
            aria-label='Preview type'
            className={[
                'absolute bottom-3 left-3 flex gap-1 rounded-md border border-white/30',
                'bg-black/30 p-1 text-white backdrop-blur-sm',
            ].join(' ')}
        >
            <button
                type='button'
                aria-label='Show 3D model'
                aria-pressed={!showArtwork}
                onClick={() => onShowArtwork(false)}
                className={[
                    'h-(--preview-control-size) w-(--preview-control-size) rounded text-sm font-semibold',
                    !showArtwork ? 'bg-white text-neutral-900' : 'hover:bg-white/15',
                ].join(' ')}
            >
                3D
            </button>
            <button
                type='button'
                aria-label='Show 2D artwork'
                aria-pressed={showArtwork}
                onClick={() => onShowArtwork(true)}
                className={[
                    'h-(--preview-control-size) w-(--preview-control-size) rounded text-sm font-semibold',
                    showArtwork ? 'bg-white text-neutral-900' : 'hover:bg-white/15',
                ].join(' ')}
            >
                2D
            </button>
        </div>
    )
}

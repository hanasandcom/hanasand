'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { buildingPath } from '@/utils/buildingPath'
import useCachedArtwork from './useCachedArtwork'
import usePreviewControlSize from './usePreviewControlSize'
import { type BuildingSort, groupBuildings } from './buildingSort'
import useBuildingPreviewRenderer from './useBuildingPreviewRenderer'
import BuildingPreviewStage from './buildingPreviewStage'
import BuildingPreviewSummary from './buildingPreviewSummary'
import BuildingPreviewList from './buildingPreviewList'
export { default as LevelSelector } from './levelSelector'
import { modelForReference, referenceKeyForArtwork, type ReviewedReferenceModel } from './referenceModels'
import { artworkForLevel } from './buildingArtwork'
import useBuildingPreviewCatalog from './useBuildingPreviewCatalog'
import type { StructureCatalogItem } from './buildingPreviewMapping'
import { type Catalog, catalogLabels, type Entry, referenceIds, selectedModel } from './buildingPreviewModels'
export { levelLabel, modelPath, selectedModel } from './buildingPreviewModels'

export default function BuildingPreview({
    catalog = 'buildings',
    titleOverride,
    initialSelected,
    onlyIds,
    showList = true,
    initialStructureData,
}: {
    catalog?: Catalog;
    titleOverride?: string;
    initialSelected?: string;
    onlyIds?: string[];
    showList?: boolean;
    initialStructureData?: StructureCatalogItem[];
}) {
    const router = useRouter()
    const { entries, ready: catalogReady, error: catalogError } = useBuildingPreviewCatalog({
        catalog,
        title: titleOverride ?? catalogLabels(catalog).title,
        initialStructureData,
    })
    const [selected, setSelected] = useState(
        initialSelected ??
      (catalog === 'characters'
          ? 'ranger'
          : catalog === 'structures'
              ? (initialStructureData?.[0]?.slug ?? 'reef-bastion')
              : 'clan-castle'),
    )
    const [selectedLevel, setSelectedLevel] = useState<
    { id: string; level: number } | null
    >(null)
    const [showArtwork, setShowArtwork] = useState(false)
    const [reviewedReferenceModels, setReviewedReferenceModels] = useState<ReviewedReferenceModel[]>([])
    const [searchOpen, setSearchOpen] = useState(false)
    const [sort, setSort] = useState<BuildingSort>('alphabetical')
    const [search, setSearch] = useState('')
    const { previewRef, size: controlSize } = usePreviewControlSize()
    const searchInput = useRef<HTMLInputElement>(null)
    const { singular, title: catalogTitle } = catalogLabels(catalog)
    const title = titleOverride ?? catalogTitle
    useEffect(() => {
        if (initialSelected) setSelected(initialSelected)
    }, [initialSelected])
    useEffect(() => {
        let active = true
        void fetch('/buildings/reference-models.json', { cache: 'no-store' })
            .then(response => response.ok ? response.json() : Promise.reject(new Error('Reference models unavailable.')))
            .then(data => {
                if (active && Array.isArray(data.models)) setReviewedReferenceModels(data.models)
            })
            .catch(() => {
                if (active) setReviewedReferenceModels([])
            })
        return () => { active = false }
    }, [])
    useEffect(() => {
        if (searchOpen) searchInput.current?.focus()
    }, [searchOpen])
    const catalogEntries = onlyIds?.length
        ? entries.filter((item) => onlyIds.includes(item.id))
        : catalog === 'buildings'
            ? entries.filter((item) => item.buildingType !== 'decoration')
            : entries
    const entry = catalogEntries.find((item) => item.id === selected)
    const level = entry && selectedLevel?.id === entry.id ? selectedLevel.level : entry?.id === 'clan-castle' ? 0 : 1
    useEffect(() => {
        if (catalogReady && entry && !entry.mesh) setShowArtwork(true)
    }, [catalogReady, entry])
    const reference = entry ? referenceIds[entry.id] : undefined
    const stats = entry?.levels?.[String(level)]
    const artwork = artworkForLevel(catalog, entry, level, reference)
    const displayArtwork = artwork
    const referenceKey = referenceKeyForArtwork(artwork)
    const reviewedModel = catalog === 'buildings' && referenceKey
        ? modelForReference(referenceKey, reviewedReferenceModels)
        : undefined
    const model = catalogReady ? (reviewedModel ?? (entry ? selectedModel(entry, level) : undefined)) : undefined
    const cachedArtwork = useCachedArtwork(
        entry,
        catalog === 'buildings' && catalogReady,
        displayArtwork,
        (value) => artworkForLevel(catalog, entry, value, reference),
    )
    const artworkReady = !displayArtwork || !!cachedArtwork[displayArtwork]
    const renderer = useBuildingPreviewRenderer({
        model,
        catalog,
        title,
        catalogReady,
        artworkReady,
    })
    const query = search.trim().toLowerCase()
    const visibleEntries = query
        ? catalogEntries.filter((item) => `${item.name} ${item.features.join(' ')}`.toLowerCase().includes(query))
        : catalogEntries
    const buildingGroups = catalog === 'buildings'
        ? groupBuildings(visibleEntries, sort)
        : [{ label: '', entries: visibleEntries }]
    function selectEntry(item: Entry) {
        setSelected(item.id)
        setShowArtwork((current) => !item.mesh || (current && !!referenceIds[item.id]))
        if (catalog === 'buildings' && item.id !== selected) {
            router.push(buildingPath(item.name), { scroll: false })
        }
        if (catalog === 'structures' && item.id !== selected) {
            router.push(`/studio/enemies/structures/${item.id}`, { scroll: false })
        }
    }

    return (
        <section
            aria-label={`${title} models`}
            className={`grid gap-5 rounded-xl border border-ui-border bg-ui-panel p-4 ${
                showList ? 'md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]' : 'md:grid-cols-1'
            }`}
        >
            {showList
                ? (
                    <BuildingPreviewList
                        catalog={catalog}
                        title={title}
                        singular={singular}
                        searchOpen={searchOpen}
                        search={search}
                        searchInput={searchInput}
                        sort={sort}
                        groups={buildingGroups}
                        selected={selected}
                        catalogReady={catalogReady}
                        visibleCount={visibleEntries.length}
                        onSearchToggle={() => {
                            setSearchOpen((value) => !value)
                            setSearch('')
                        }}
                        onSearchChange={setSearch}
                        onSearchClose={() => {
                            setSearchOpen(false)
                            setSearch('')
                        }}
                        onSortChange={setSort}
                        onSelect={selectEntry}
                    />
                )
                : null}
            <div>
                <BuildingPreviewStage
                    previewRef={previewRef}
                    controlSize={controlSize}
                    model={model}
                    entry={entry}
                    title={title}
                    singular={singular}
                    catalog={catalog}
                    renderer={renderer}
                    catalogReady={catalogReady}
                    showArtwork={showArtwork}
                    displayArtwork={displayArtwork}
                    cachedArtwork={cachedArtwork}
                    artwork={!!artwork}
                    level={level}
                    reference={reference}
                    onSelectLevel={setSelectedLevel}
                    onShowArtwork={setShowArtwork}
                />
                <BuildingPreviewSummary
                    entry={entry}
                    catalog={catalog}
                    level={level}
                    stats={stats}
                    loading={!catalogReady || (!!model && renderer.progress !== null)}
                    showMaterials={renderer.showMaterials}
                    areas={renderer.areas}
                    error={catalogError || renderer.error}
                />
            </div>
        </section>
    )
}

'use client'

import { useEffect, useState } from 'react'
import { bundledStudioBuildings, getCachedStudioBuildings, loadStudioBuildings } from '@/utils/studioBuildings'
import { mapStructureItem, type StructureCatalogItem } from './buildingPreviewMapping'
import type { Catalog, Entry } from './buildingPreviewModels'

type Args = {
    catalog: Catalog;
    title: string;
    initialStructureData?: StructureCatalogItem[];
}

export default function useBuildingPreviewCatalog({ catalog, title, initialStructureData }: Args) {
    const [entries, setEntries] = useState<Entry[]>(() =>
        catalog === 'buildings'
            ? bundledStudioBuildings
            : catalog === 'structures' && initialStructureData
                ? initialStructureData.map(mapStructureItem)
                : []
    )
    const [ready, setReady] = useState(
        catalog === 'structures' && !!initialStructureData?.length,
    )
    const [error, setError] = useState('')

    useEffect(() => {
        let active = true
        setError('')
        if (catalog === 'buildings') {
            const cached = getCachedStudioBuildings()
            if (cached?.length) {
                setEntries(cached)
                setReady(true)
            }
            void loadStudioBuildings()
                .then((data) => {
                    if (active) {
                        setEntries(data)
                        setReady(true)
                    }
                })
                .catch(() => {
                    if (active) setError(`${title} catalog could not be loaded.`)
                })
        } else if (catalog === 'structures' && initialStructureData?.length) {
            // Keep the server-provided entries stable during initial hydration.
            setReady(true)
        } else {
            const path = catalog === 'structures' ? '/enemy-structures/catalog.json' : `/${catalog}/catalog.json`
            void fetch(path)
                .then((response) => response.json())
                .then((data) => {
                    const source = catalog === 'structures' ? data.structures : data[catalog]
                    const mapped = catalog === 'structures' ? source.map(mapStructureItem) : source
                    if (active) {
                        setEntries(mapped)
                        setReady(true)
                    }
                })
                .catch(() => {
                    if (active) setError(`${title} catalog could not be loaded.`)
                })
        }
        return () => {
            active = false
        }
    }, [catalog, title, initialStructureData])

    return { entries, ready, error }
}

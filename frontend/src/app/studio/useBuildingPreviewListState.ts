'use client'

import { useEffect, useRef, useState } from 'react'
import type { BuildingSort } from './buildingSort'

export default function useBuildingPreviewListState() {
    const [searchOpen, setSearchOpen] = useState(false)
    const [sort, setSort] = useState<BuildingSort>('alphabetical')
    const [search, setSearch] = useState('')
    const searchInput = useRef<HTMLInputElement>(null)

    useEffect(() => {
        if (searchOpen) searchInput.current?.focus()
    }, [searchOpen])

    return { searchOpen, setSearchOpen, sort, setSort, search, setSearch, searchInput }
}

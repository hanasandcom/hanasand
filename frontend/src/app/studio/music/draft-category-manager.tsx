'use client'

import { useState } from 'react'
import { Plus, X } from 'lucide-react'

type Props = {
    query: string
    categoryFilter: string
    categories: string[]
    customCategories: string[]
    onQueryChange: (value: string) => void
    onCategoryFilterChange: (value: string) => void
    onCreateCategory: (label: string) => Promise<boolean>
    onDeleteCategory: (label: string) => void
}

export default function DraftCategoryManager(props: Props) {
    const [newCategory, setNewCategory] = useState('')
    const [error, setError] = useState('')
    const [adding, setAdding] = useState(false)

    async function addCategory() {
        setAdding(true)
        setError('')
        if (await props.onCreateCategory(newCategory)) setNewCategory('')
        else setError('Could not add category. Check its name or try again.')
        setAdding(false)
    }

    return (
        <div className='shrink-0 space-y-2 border-b border-ui-border p-3'>
            <div className='grid grid-cols-[minmax(0,1fr)_auto] gap-2'>
                <input
                    value={props.query}
                    onChange={event => props.onQueryChange(event.target.value)}
                    aria-label='Search drafts by name'
                    placeholder='Search drafts…'
                    className={[
                        'min-w-0 rounded-lg border border-ui-border bg-ui-canvas',
                        'px-3 py-2 text-sm text-ui-text outline-none placeholder:text-ui-muted',
                    ].join(' ')}
                />
                <select
                    aria-label='Filter drafts by category'
                    value={props.categoryFilter}
                    onChange={event => props.onCategoryFilterChange(event.target.value)}
                    className='max-w-36 rounded-lg border border-ui-border bg-ui-canvas px-2 py-2 text-xs text-ui-text'
                >
                    <option value=''>All categories</option>
                    {props.categories.map(category => (
                        <option key={category} value={category}>
                            {category}
                        </option>
                    ))}
                </select>
            </div>
            <div className='flex gap-2'>
                <input
                    value={newCategory}
                    onChange={event => setNewCategory(event.target.value)}
                    onKeyDown={event => {
                        if (event.key !== 'Enter') return
                        event.preventDefault()
                        void addCategory()
                    }}
                    maxLength={40}
                    aria-label='New category name'
                    placeholder='Add a custom category'
                    className={[
                        'min-w-0 flex-1 rounded-lg border border-ui-border bg-ui-canvas',
                        'px-3 py-1.5 text-xs text-ui-text outline-none placeholder:text-ui-muted',
                    ].join(' ')}
                />
                <button
                    type='button'
                    disabled={adding || !newCategory.trim()}
                    onClick={() => void addCategory()}
                    className={[
                        'inline-flex items-center gap-1 rounded-lg border border-ui-border',
                        'px-2.5 py-1.5 text-xs text-ui-muted hover:bg-ui-raised',
                        'disabled:opacity-50',
                    ].join(' ')}
                >
                    <Plus className='h-3.5 w-3.5' />
                    Add
                </button>
            </div>
            {error ? (
                <p role='alert' className='text-xs text-ui-danger'>
                    {error}
                </p>
            ) : null}
            {props.customCategories.length ? (
                <div className='flex flex-wrap gap-1'>
                    {props.customCategories.map(category => (
                        <button
                            key={category}
                            type='button'
                            onClick={() => props.onDeleteCategory(category)}
                            title={`Delete ${category}`}
                            className={[
                                'inline-flex items-center gap-1 rounded-full bg-ui-raised',
                                'px-2 py-0.5 text-[10px] text-ui-muted hover:text-ui-danger',
                            ].join(' ')}
                        >
                            {category}
                            <X className='h-3 w-3' />
                        </button>
                    ))}
                </div>
            ) : null}
        </div>
    )
}

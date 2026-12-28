import { ArrowDown, ArrowUp, Check, CornerUpRight, MoreHorizontal, Pencil, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { QueuedPromptDisplay } from '../workbench/promptQueue'

const actionClass = 'grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text'

export function QueuedPromptList({ queuedPrompts, onMove, onEdit, onDelete, onSendNext }: {
    queuedPrompts: QueuedPromptDisplay[]
    onMove: (id: string, direction: 'up' | 'down') => void
    onEdit: (id: string, prompt: string) => void
    onDelete: (id: string) => void
    onSendNext: (id: string) => void
}) {
    const [editingId, setEditingId] = useState<string | null>(null)
    const [editingPrompt, setEditingPrompt] = useState('')
    if (!queuedPrompts.length) return null

    return (
        <ol aria-label='Queued messages' className='mb-2 max-h-32 space-y-1.5 overflow-y-auto'>
            {queuedPrompts.map((queued, index) => <li
                key={queued.id}
                className='flex items-center gap-1.5 rounded-xl border border-ui-border bg-ui-panel px-2 py-1.5 text-xs'
            >
                <span className='w-5 shrink-0 text-center text-ui-muted'>{index + 1}</span>
                {editingId === queued.id
                    ? <>
                        <input
                            autoFocus
                            aria-label='Edit queued message'
                            value={editingPrompt}
                            onChange={(event) => setEditingPrompt(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault()
                                    onEdit(queued.id, editingPrompt)
                                    setEditingId(null)
                                }
                                if (event.key === 'Escape') setEditingId(null)
                            }}
                            className='min-w-0 flex-1 rounded-lg border border-ui-border bg-ui-canvas px-2 py-1 text-ui-text outline-none'
                        />
                        <button type='button' aria-label='Save queued message' title='Save' onClick={() => {
                            onEdit(queued.id, editingPrompt)
                            setEditingId(null)
                        }} className={actionClass}><Check className='h-3.5 w-3.5' /></button>
                        <button type='button' aria-label='Cancel editing queued message' title='Cancel'
                            onClick={() => setEditingId(null)} className={actionClass}><X className='h-3.5 w-3.5' /></button>
                    </>
                    : <>
                        <span className='min-w-0 flex-1 truncate text-ui-text' title={queued.prompt}>
                            {queued.prompt || 'Image message'}
                            {queued.attachmentCount ? <span className='ml-1 text-ui-muted'>
                                · {queued.attachmentCount} image{queued.attachmentCount === 1 ? '' : 's'}
                            </span> : null}
                        </span>
                        <button type='button' aria-label='Send this message next' title='Send next'
                            onClick={() => onSendNext(queued.id)}
                            className='inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-ui-muted
                                hover:bg-ui-raised hover:text-ui-text'>
                            <CornerUpRight className='h-3.5 w-3.5' /><span>Next</span>
                        </button>
                        <button type='button' aria-label='Delete queued message' title='Delete'
                            onClick={() => onDelete(queued.id)} className={`${actionClass} hover:text-ui-danger`}>
                            <Trash2 className='h-3.5 w-3.5' />
                        </button>
                        <details className='relative shrink-0'>
                            <summary aria-label='More queued message actions' title='More'
                                className={`${actionClass} list-none [&::-webkit-details-marker]:hidden`}>
                                <MoreHorizontal className='h-3.5 w-3.5' />
                            </summary>
                            <div className='absolute right-0 top-full z-20 mt-1 grid min-w-32 gap-0.5 rounded-xl
                                border border-ui-border bg-ui-panel p-1 shadow-lg'>
                                <button type='button' disabled={index === 0} onClick={(event) => {
                                    onMove(queued.id, 'up')
                                    event.currentTarget.closest('details')?.removeAttribute('open')
                                }} className='flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-ui-text
                                    hover:bg-ui-raised disabled:opacity-40'>
                                    <ArrowUp className='h-3.5 w-3.5' /> Move up
                                </button>
                                <button type='button' disabled={index === queuedPrompts.length - 1} onClick={(event) => {
                                    onMove(queued.id, 'down')
                                    event.currentTarget.closest('details')?.removeAttribute('open')
                                }} className='flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-ui-text
                                    hover:bg-ui-raised disabled:opacity-40'>
                                    <ArrowDown className='h-3.5 w-3.5' /> Move down
                                </button>
                                <button type='button' onClick={(event) => {
                                    setEditingId(queued.id)
                                    setEditingPrompt(queued.prompt)
                                    event.currentTarget.closest('details')?.removeAttribute('open')
                                }} className='flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-ui-text hover:bg-ui-raised'>
                                    <Pencil className='h-3.5 w-3.5' /> Edit
                                </button>
                            </div>
                        </details>
                    </>}
            </li>)}
        </ol>
    )
}

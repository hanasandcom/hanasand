import type { Dispatch, SetStateAction } from 'react'
import { Copy, Settings2, FilePlus, FolderPlus, Pencil, Trash2 } from 'lucide-react'
import type { FileNodeViewActions } from './fileNodeTypes'

export function RenameInput({ value, setValue, onSave, onCancel }: {
    value: string
    setValue: Dispatch<SetStateAction<string>>
    onSave: () => Promise<void>
    onCancel: () => void
}) {
    return (
        <input
            autoFocus
            value={value}
            onClick={event => event.stopPropagation()}
            onChange={event => setValue(event.target.value)}
            onBlur={() => void onSave()}
            onKeyDown={event => {
                if (event.key === 'Enter') {
                    event.preventDefault()
                    void onSave()
                }
                if (event.key === 'Escape') {
                    event.preventDefault()
                    onCancel()
                }
            }}
            className='min-w-0 flex-1 rounded border border-ui-primary/35 bg-ui-panel px-1 text-sm text-ui-text outline-none'
        />
    )
}

type FileNodeActionHandlers = Pick<FileNodeViewActions, 'onStartCreate' | 'onStartRename' | 'onDuplicate'>

export function FileNodeActions({ busy, actions, onDelete }: {
    busy: boolean
    actions: FileNodeActionHandlers
    onDelete: () => void
}) {
    const buttonClass = 'grid h-6 w-6 place-items-center rounded text-ui-muted transition hover:bg-ui-panel hover:text-ui-text disabled:cursor-not-allowed disabled:opacity-40'

    return (
        <div className='group/tools absolute right-1 flex items-center rounded-md bg-ui-raised'>
            <button type='button' aria-label='Show item actions' className='hidden size-6 place-items-center [@media(hover:none)]:grid'
                onClick={event => { event.stopPropagation(); event.currentTarget.focus() }}>
                <Settings2 size={14} />
            </button>
            <div className='pointer-events-none absolute right-0 flex items-center gap-0.5 rounded-md bg-ui-raised opacity-0 group-hover/node:pointer-events-auto group-hover/node:opacity-100 group-focus-within/tools:pointer-events-auto group-focus-within/tools:opacity-100'>
                <button type='button' aria-label='Create file here' disabled={busy} onClick={stopAnd(() => actions.onStartCreate('file'))} className={buttonClass}>
                    <FilePlus className='h-3.5 w-3.5' />
                </button>
                <button type='button' aria-label='Create folder here' disabled={busy} onClick={stopAnd(() => actions.onStartCreate('folder'))} className={buttonClass}>
                    <FolderPlus className='h-3.5 w-3.5' />
                </button>
                <button type='button' aria-label='Rename item' disabled={busy} onClick={stopAnd(actions.onStartRename)} className={buttonClass}>
                    <Pencil className='h-3.5 w-3.5' />
                </button>
                <button type='button' aria-label='Duplicate item' disabled={busy} onClick={stopAnd(actions.onDuplicate)} className={buttonClass}>
                    <Copy className='h-3.5 w-3.5' />
                </button>
                <button type='button' aria-label='Delete item' disabled={busy} onClick={stopAnd(onDelete)} className={`${buttonClass} hover:text-ui-text`}>
                    <Trash2 className='h-3.5 w-3.5' />
                </button>
            </div>
        </div>
    )
}

function stopAnd(action: () => void) {
    return (event: React.MouseEvent<HTMLButtonElement>) => {
        event.preventDefault()
        event.stopPropagation()
        action()
    }
}

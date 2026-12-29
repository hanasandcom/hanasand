import { useCallback, useRef, useState, type PointerEvent } from 'react'
import { Archive, ArchiveRestore, Copy, ExternalLink, Eye, EyeOff, FolderOpen, GitBranch, List, ListChecks, Pencil, Pin, PinOff, Share2, Trash2, X } from 'lucide-react'
import { ChatContextMenu, type ChatContextMenuItem } from './chatContextMenu'
import { formatTranscript } from './chatConversationRow'
import { AppConfirmDialog, AppPromptDialog } from '@/components/ui/appDialog'
import type { ConversationList } from './chatConversationList'

type Props = React.ComponentProps<typeof ConversationList>
const rowId = (target: EventTarget) => target instanceof Element ? target.closest<HTMLElement>('[data-chat-id]')?.dataset.chatId : undefined
export function useChatSelection(chats: AIConversation[]) {
    const [ids, select] = useState<string[] | null>(null)
    const drag = useRef<{ start: string, base: string[], moved: boolean, scroll: number, rows: { id?: string, top: number, bottom: number }[] } | null>(null)
    const selected = chats.filter(chat => ids?.includes(chat.id))
    const toggle = (id: string) => select(current => current?.includes(id) ? current.filter(item => item !== id) : [...current || [], id])
    const handlers = {
        onPointerDownCapture(e: PointerEvent) {
            drag.current = null
            const start = rowId(e.target)
            if (!start || e.button || e.pointerType === 'touch' || (e.target as Element).closest('input')) return
            const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-chat-id]'), row => {
                const { top, bottom } = row.getBoundingClientRect()
                return { id: row.dataset.chatId, top, bottom }
            })
            drag.current = { start, base: ids || [], moved: false, rows, scroll: e.currentTarget.scrollTop }
        },
        onPointerMove(e: PointerEvent) {
            const state = drag.current
            if (!state || !(e.buttons & 1)) return
            const y = e.clientY + e.currentTarget.scrollTop - state.scroll
            const end = state.rows.find(row => y >= row.top && y < row.bottom)?.id
            if (!end || (!state.moved && end === state.start)) return
            const from = chats.findIndex(c => c.id === state.start)
            const to = chats.findIndex(c => c.id === end)
            if (from < 0 || to < 0) return
            if (!state.moved) e.currentTarget.setPointerCapture(e.pointerId)
            state.moved = true
            const range = chats.slice(Math.min(from,to), Math.max(from,to)+1).map(c => c.id)
            select(state.base.includes(state.start) ? state.base.filter(id => !range.includes(id)) : [...new Set([...state.base, ...range])])
        },
        onClickCapture(e: React.MouseEvent) {
            if (drag.current?.moved && e.detail) { e.stopPropagation(); e.preventDefault() }
            drag.current = null
        },
    }
    return { ids, selected, toggle, select, handlers }
}

export function ChatSelectionBar({ state, actions, labels }: {
    state: ReturnType<typeof useChatSelection>, actions: Props, labels: { projects: string[], sections: string[] }
}) {
    const { selected, select, ids } = state
    const { onRenameConversation, onPatchConversation, onDeleteConversation, onArchiveConversation, archived, setStatusNotice } = actions
    const [menu, setMenu] = useState<{ x: number, y: number } | null>(null)
    const close = useCallback(() => setMenu(null), [])
    const [panel, show] = useState('')
    const [targets, setTargets] = useState<AIConversation[]>([])
    const finish = () => { show(''); select(null); close() }
    const prepare = (name: string) => { setTargets(selected); show(name); close() }
    const run = (fn: (c: AIConversation) => void) => { selected.forEach(fn); finish() }
    const patch = (chat: AIConversation, key: string, value: string | null) =>
        onPatchConversation(chat.id, { workspaceMeta: { ...chat.workspaceMeta, [key]: value } })
    const pinned = selected.every(c => c.workspaceMeta?.sidebarPinnedAt)
    const unread = selected.every(c => c.workspaceMeta?.sidebarUnreadAt)
    const link = (c: AIConversation) => new URL('/ai/' + c.id, window.location.origin).href
    const copy = async (links: boolean) => {
        try {
            await navigator.clipboard.writeText(selected.map(c => links ? link(c) : c.title + '\n' + formatTranscript(c)).join(links ? '\n' : '\n\n'))
            setStatusNotice(links ? 'Chat links copied.' : 'Chats copied.')
            finish()
        } catch { setStatusNotice('Could not copy to clipboard.'); close() }
    }
    const items: ChatContextMenuItem[] = [
        { label: 'Rename', icon: <Pencil />, onSelect: () => prepare('rename') },
        { label: pinned ? 'Unpin' : 'Pin', icon: pinned ? <PinOff /> : <Pin />, onSelect: () => run(c => patch(c, 'sidebarPinnedAt', pinned ? null : new Date().toISOString())) },
        { label: unread ? 'Mark as read' : 'Mark as unread', icon: unread ? <Eye /> : <EyeOff />, onSelect: () => run(c => patch(c, 'sidebarUnreadAt', unread ? null : new Date().toISOString())) },
        { label: 'Move to project…', icon: <FolderOpen />, onSelect: () => prepare('project') },
        { label: 'Move to section…', icon: <List />, onSelect: () => prepare('section') },
        { label: 'Branch chats', icon: <GitBranch />, onSelect: () => { actions.onBranchConversation(selected[0], selected); finish() } },
        { label: 'Share chat links', icon: <Share2 />, onSelect: () => void copy(true) },
        { label: 'Copy chats', icon: <Copy />, onSelect: () => void copy(false) },
        { label: 'Open in new tabs', icon: <ExternalLink />, onSelect: () => run(c => window.open(link(c), '_blank', 'noopener,noreferrer')) },
        { label: archived ? 'Restore' : 'Archive', icon: archived ? <ArchiveRestore /> : <Archive />, onSelect: () => run(c => onArchiveConversation(c.id, !archived, selected.map(item => item.id))) },
        { label: 'Delete chats…', icon: <Trash2 />, danger: true, onSelect: () => prepare('delete') },
    ]
    const project = panel === 'project'
    return <div className='relative text-xs text-ui-muted'>
        <div className='flex h-7 items-center gap-2 px-1'>
            <span className='mr-auto'>{ids ? selected.length + ' selected' : archived ? 'Archived' : 'Chats'}</span>
            {ids && <button disabled={!selected.length} className='disabled:opacity-40' onClick={e => {
                const rect = e.currentTarget.getBoundingClientRect()
                setMenu({ x: Math.max(4, Math.min(rect.left, window.innerWidth - 292)), y: Math.max(4, Math.min(rect.bottom, window.innerHeight - Math.min(480, window.innerHeight * .8) - 6)) })
            }}>Actions ▾</button>}
            <button className='grid size-7 place-items-center rounded hover:bg-ui-raised' aria-label={ids ? 'Cancel selection' : 'Select chats'}
                onClick={() => ids ? finish() : select([])}>{ids ? <X size={16} /> : <ListChecks size={17} />}</button>
        </div>
        {menu && selected.length > 0 && <ChatContextMenu title='Selected chats' position={menu} items={items} onClose={close} />}
        {panel === 'rename' && <div className='absolute inset-x-0 top-full z-40 max-h-[45vh] space-y-2 overflow-y-auto rounded-xl border border-ui-border bg-ui-panel p-2 shadow-xl [scrollbar-width:none]'
            onKeyDown={e => { if (e.key === 'Escape') finish() }}>
            {targets.map((c,i) => <TitleInput key={c.id} chat={c} first={!i} save={onRenameConversation} />)}
            <button onClick={finish} className='w-full py-1 text-ui-primary'>Done</button>
        </div>}
        <AppPromptDialog open={project || panel === 'section'} title={project ? 'Move to project' : 'Move to section'}
            label={project ? 'Project name' : 'Section name'} initialValue='' suggestions={project ? labels.projects : labels.sections}
            onCancel={() => show('')} onConfirm={value => {
                targets.forEach(c => patch(c, project ? 'sidebarProject' : 'sidebarSection', value.trim() || null))
                finish()
            }} />
        <AppConfirmDialog open={panel === 'delete'} title={'Delete ' + targets.length + ' chats?'} tone='danger'
            body='This permanently deletes the selected chats and their messages.' confirmLabel='Delete chats'
            onCancel={() => show('')} onConfirm={() => {
                const batch = targets.map(c => c.id)
                targets.forEach(c => onDeleteConversation(c.id, batch))
                finish()
            }} />
    </div>
}

function TitleInput({ chat, first, save }: { chat: AIConversation, first: boolean, save: Props['onRenameConversation'] }) {
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    const last = useRef(chat.title)
    function flush(value: string) {
        clearTimeout(timer.current)
        if (!value.trim() || last.current === value.trim()) return
        last.current = value.trim()
        save(chat.id, last.current)
    }
    return <input autoFocus={first} defaultValue={chat.title} aria-label={'Rename ' + chat.title} maxLength={120}
        className='w-full rounded-md border border-ui-border bg-ui-raised p-2 text-sm text-ui-text focus:border-ui-primary'
        onChange={e => { const value = e.target.value; clearTimeout(timer.current); timer.current = setTimeout(() => flush(value), 240) }}
        onBlur={e => { flush(e.target.value); e.target.value = last.current }}
        onKeyDown={e => { if (e.key === 'Enter') { flush(e.currentTarget.value); (e.currentTarget.nextElementSibling as HTMLElement)?.focus() } }} />
}

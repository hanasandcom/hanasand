import type { CodeItem } from '@/utils/codeReviewTypes'
import { StatusIcon } from './codeReviewShared'

export function CodeItemLink({ item, selected = false, onSelect }: {
    item: CodeItem
    selected?: boolean
    onSelect: (id: string) => void
}) {
    const path = item.title.replace(new RegExp('^' + item.kind + '/'), '')
    return <button aria-current={selected ? 'true' : undefined} onClick={() => onSelect(item.id)}>
        <span className='sr-only'>{item.deleted ? 'Deleted · ' : ''}{item.title}</span>
        <span aria-hidden='true' title={item.title} className='code-path'><bdi>{item.deleted ? 'Deleted · ' : ''}{path}</bdi></span>
        <StatusIcon item={item} />
    </button>
}

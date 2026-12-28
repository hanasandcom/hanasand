import { useEffect } from 'react'
import { ChevronRight, File, Folder } from 'lucide-react'

type Node = { name: string, path: string, file?: File, children: Map<string, Node> }
function tree(files: File[]) {
    const root: Node = { name: '', path: '', children: new Map() }
    for (const file of files) {
        const parts = file.name.replace(/^\/+/, '').split('/').filter(Boolean)
        let parent = root
        parts.forEach((name, index) => {
            let child = parent.children.get(name)
            if (!child) {
                child = { name, path: [...(parent.path ? [parent.path] : []), name].join('/'), children: new Map() }
                parent.children.set(name, child)
            }
            if (index === parts.length - 1) child.file = file
            parent = child
        })
    }
    return root.children
}

function prettySize(bytes: number) {
    return bytes < 1024 ? `${bytes} B` : bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

function Entry({ node, depth, select }: { node: Node, depth: number, select: (file: File) => void }) {
    if (node.file) return <button onClick={() => select(node.file!)} title={node.path}
        className='flex w-full items-center gap-2 rounded-lg py-2 pr-2 text-left text-sm hover:bg-ui-muted/10'
        style={{ paddingLeft: 10 + depth * 18 }}>
        <File size={15} className='shrink-0 text-ui-muted'/><span className='min-w-0 flex-1 truncate'>{node.name}</span>
        <span className='text-[11px] text-ui-muted'>{prettySize(node.file.size)}</span>
    </button>
    return <details open={depth === 0} className='group'>
        <summary className={['flex cursor-pointer list-none items-center gap-2 rounded-lg py-2 pr-2 text-sm',
            'hover:bg-ui-muted/10 [&::-webkit-details-marker]:hidden'].join(' ')}
        style={{ paddingLeft: 8 + depth * 18 }}>
            <ChevronRight size={14} className='shrink-0 transition-transform group-open:rotate-90'/>
            <Folder size={15} className='shrink-0 text-amber-400'/><span className='truncate'>{node.name}</span>
        </summary>
        {[...node.children.values()].map(child => <Entry key={child.path} node={child} depth={depth + 1} select={select}/>) }
    </details>
}

export function ArchiveTree({ files, select, initialPath }: {
    files: File[], select: (file: File) => void, initialPath?: string,
}) {
    useEffect(() => {
        if (!initialPath) return
        const path = initialPath.replace(/^\/+/, '')
        const match = files.find(file => file.name.replace(/^\/+/, '') === path)
        if (match) select(match)
    }, [files, initialPath, select])
    const size = files.reduce((sum, file) => sum + file.size, 0)
    return <div className='min-h-0 overflow-auto p-3'>
        <div className='mb-3 flex items-center gap-2 text-xs text-ui-muted'>
            <span>{files.length} {files.length === 1 ? 'file' : 'files'}</span>
            <span aria-hidden>·</span><span>{prettySize(size)} expanded</span>
        </div>
        {files.length ? [...tree(files).values()].map(node => <Entry key={node.path} node={node} depth={0} select={select}/>)
            : <p className='py-4 text-sm text-ui-muted'>This archive has no previewable files.</p>}
    </div>
}

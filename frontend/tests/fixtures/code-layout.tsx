import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { History, Menu, Redo2, SlidersHorizontal, Undo2 } from 'lucide-react'
import SheetEditor from '../../src/app/thesis/sheetEditor'
import CodeReview from '../../src/app/thesis/codeReview'

function Example() {
    const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
    return <section className='code-sheet mx-auto w-full max-w-[96rem] p-4 text-ui-text'>
        <SheetEditor contentOnly canEdit sheet={{ id: 'Code', title: '# Code', name: 'Code', body: '' }}
            onChange={() => undefined}
            actions={<><div ref={setToolbar} className='flex' />
                {[Menu, Undo2, Redo2, History].map((Icon, i) => <button aria-label={['Page menu', 'Undo', 'Redo', 'History'][i]} key={i} disabled={i === 1 || i === 2}><Icon size={18} /></button>)}</>}
            trailingActions={<button aria-label='Sheet settings'><SlidersHorizontal size={18} /></button>} />
        <CodeReview toolbar={toolbar} canReview />
    </section>
}
createRoot(document.getElementById('root')!).render(<Example />)

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { warmPreview } from './WebsitePreview'
import PreviewStudio, { type Revision } from './PreviewStudio'
import { nextFiles } from './nextFiles'

export function useStudio(conversation: AIConversation | null, ask: (prompt: string) => void) {
    const [history, setHistory] = useState<Revision[]>([])
    const [active, setActive] = useState('')
    const [phone, setPhone] = useState(false)
    const [showChat, setShowChat] = useState(false)
    const generated = useMemo(() => conversation?.messages.filter(m =>
        m.role === 'assistant' && !m.pending && !m.error && m.content && nextFiles(m.content).length
    ).map(m => ({ id: m.id, source: m.content })) || [], [conversation?.messages])
    const latest = generated.at(-1)?.id
    useEffect(() => {
        setHistory([])
        setActive('')
    }, [conversation?.id])
    useEffect(() => {
        if (!latest) return
        void warmPreview().catch(() => {})
        setHistory(previous => [...previous, ...generated.filter(m => !previous.some(v => v.id === m.id))])
        setActive(id => id ? latest : '')
        setShowChat(false)
    }, [latest])
    const current = history.find(v => v.id === active)
    function open(id: string) {
        setActive(id)
        setShowChat(false)
    }
    function wrap(children: React.ReactNode) {
        if (!current) return children
        return createPortal(<div role='dialog' aria-label='App workspace' className='fixed inset-0 z-[9999] grid
            grid-cols-1 overflow-hidden bg-ui-canvas text-ui-text md:grid-cols-[minmax(320px,38%)_minmax(0,1fr)]'>
            <div className={(showChat ? 'flex' : 'hidden') + ' min-h-0 min-w-0 flex-col border-r border-ui-border md:flex'}>
                <button type='button' className='p-3 text-sm md:hidden' onClick={() => setShowChat(false)}>View app ↗</button>
                {children}
            </div>
            <div className={(showChat ? 'hidden' : 'block') + ' min-h-0 min-w-0 md:block'}>
                <PreviewStudio phone={phone} setPhone={setPhone} key={current.id} current={current} versions={history} close={() => setActive('')}
                    select={version => open(version.id)} ask={ask} chat={() => setShowChat(true)}
                    save={version => { setHistory([...history, version]); open(version.id) }}/>
            </div>
        </div>, document.body)
    }
    return { open, wrap, visible: !!current }
}

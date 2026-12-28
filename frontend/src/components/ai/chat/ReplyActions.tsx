import { useState } from 'react'
import { Check, Copy, RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react'
import { getCookie } from 'hanasand/cookies'

export function ReplyActions({ chat, message, retry }: {
    chat: AIConversation, message: AIConversationMessage, retry?: (prompt: string) => void,
}) {
    const [copied, setCopied] = useState(false)
    const [failed, setFailed] = useState(false)
    const viewer = typeof document === 'undefined' ? null : getCookie('id')
    const key = 'ai.rating.' + (viewer || 'guest') + '.' + message.id
    const [rating, setRating] = useState(() => {
        try { return localStorage.getItem(key) || '' } catch { return '' }
    })
    const index = chat.messages.findIndex(m => m.id === message.id)
    const prompt = chat.messages.slice(0, index).findLast(m => m.role === 'user' && !m.metadata?.agentThread
        && (!chat.isGroup || (viewer && m.authorId === message.authorId && m.authorId === viewer)))
    const button = 'grid size-7 place-items-center rounded-lg hover:bg-ui-raised hover:text-ui-text aria-pressed:text-ui-primary'
    return <div className={'mt-1 flex items-center gap-0.5 text-ui-muted transition-opacity ' +
        (message.error ? '' : '[@media(hover:hover)]:opacity-0 group-hover/reply:opacity-100 focus-within:opacity-100')}>
        <button type='button' className={button} title='Copy response' aria-label='Copy response' onClick={async () => {
            try {
                await navigator.clipboard.writeText(message.content)
                setCopied(true)
                setFailed(false)
                setTimeout(() => setCopied(false), 1600)
            } catch { setFailed(true) }
        }}>{copied ? <Check size={14}/> : <Copy size={14}/>}</button>
        {(['Helpful', 'Not helpful'] as const).map(label => <button type='button' key={label} title={label} aria-label={label}
            className={button} aria-pressed={rating === label} onClick={() => {
                const next = label === rating ? '' : label
                setRating(next)
                try { localStorage.setItem(key, next) } catch { /* Keep the selection in memory. */ }
            }}>{label === 'Helpful' ? <ThumbsUp size={14}/> : <ThumbsDown size={14}/>}</button>)}
        {retry && prompt?.content && <button type='button' className={button} title='Retry' aria-label='Retry'
            onClick={() => retry(prompt.content)}><RotateCcw size={14}/></button>}
        {failed && <span role='status' className='text-xs'>Copy unavailable</span>}
    </div>
}

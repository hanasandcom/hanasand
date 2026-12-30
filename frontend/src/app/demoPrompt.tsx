import { ArrowUp, RefreshCw, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { openHomeChat } from '@/components/header/homeChat'
import type { Tool } from './homepageTools'
import styles from './productDemo.module.css'

const suggestions = {
    compute: [
        'Which host has the most room for web-01?',
        'What should I check if web-01 takes too long to start?',
        'How much headroom would I have if I doubled the memory on web-01?',
    ],
    workspaces: [
        'Can you add quantity controls to the bakery cart?',
        'Which edge cases should I test before shipping the cart?',
        'How can I make the cart easier to use on a phone?',
    ],
    testing: [
        'How steady is GET /menu with 1,000 concurrent users?',
        'What changes when traffic climbs from 1,000 to 5,000 users?',
        'At 10,000 users, when does GET /menu exceed my LIMIT ms target?',
    ],
    sandbox: [
        'What should I check before opening hanasand.com/PATH?',
        'Where does hanasand.com/PATH redirect?',
        'Summarize the network activity for hanasand.com/PATH.',
    ],
    passwords: [
        'How do I check a password without sharing it?',
        'How does a private breach check work?',
        'What should I do if I reused a leaked password?',
    ],
    logs: [
        'Show me the busiest service in the last hour.',
        'Which errors started after the latest deployment?',
        'Can you trace a slow request across services?',
    ],
}

type Props = {
    tool: Tool, view: number, target: string, limit: number, elapsed: number, animate: boolean, next: () => void
}

export default function DemoPrompt({ tool, view, target, limit, elapsed, animate, next }: Props) {
    const [draft, edit] = useState<string>()
    const [focused, focus] = useState<string>()
    const prompt = suggestions[tool][view].replace('/PATH', target).replace('LIMIT', String(limit))
    const text = draft ?? focused ?? prompt
    const typing = animate && draft === undefined && !focused
    const shown = typing ? prompt.slice(0, 1 + Math.floor(elapsed / 32)) : text
    return <form className={styles.composer} onSubmit={event => {
        event.preventDefault()
        if (text.trim()) openHomeChat(text)
    }}>
        <div className='flex items-center gap-2 text-xs font-medium text-ui-muted'>
            <Sparkles size={15} className='text-ui-danger' aria-hidden /> Ask Hanasand AI
            <button className={styles.shuffle} type='button' aria-label='Next suggestion' title='Next suggestion'
                hidden={!!draft} onClick={() => { edit(undefined); next() }}><RefreshCw size={14} /></button>
        </div>
        <div className='flex items-end gap-3'>
            <textarea name='question' rows={3} aria-label='Ask Hanasand AI' placeholder={draft === undefined ? shown : 'Ask a question…'}
                value={draft ?? ''} onChange={event => edit(event.target.value)}
                onFocus={() => focus(text)} onBlur={() => focus(undefined)}
                onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault()
                        event.currentTarget.form?.requestSubmit()
                    }
                }} />
            <button className={styles.send} disabled={!text.trim()} aria-label='Send to Hanasand AI' title='Send to Hanasand AI'>
                <ArrowUp size={19} strokeWidth={2.3} />
            </button>
        </div>
    </form>
}

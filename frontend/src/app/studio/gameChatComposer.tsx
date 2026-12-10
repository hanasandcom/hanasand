import Link from 'next/link'

type Props = {
    canSend: boolean;
    draft: string;
    onDraftChange: (value: string) => void;
    onSend: () => void;
}

export default function GameChatComposer({ canSend, draft, onDraftChange, onSend }: Props) {
    if (!canSend) {
        return (
            <p className='border-t border-ui-border px-4 py-4 text-sm'>
                <Link href='/login?path=%2Fstudio' className='text-blue-400 hover:underline focus-visible:underline'>
                    Sign in
                </Link>{' '}
                to use world chat.
            </p>
        )
    }
    return (
        <form
            onSubmit={(event) => {
                event.preventDefault()
                onSend()
            }}
            className='flex gap-2 border-t border-ui-border p-3'
        >
            <input
                aria-label='Message the world'
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                maxLength={500}
                className='min-w-0 flex-1 rounded-lg border border-ui-border bg-ui-canvas px-3 py-2 text-sm'
            />
            <button type='submit' className='rounded-lg bg-ui-primary px-3 py-2 text-sm text-ui-on-primary'>
                Send
            </button>
        </form>
    )
}

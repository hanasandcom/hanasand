'use client'

import Link from 'next/link'
import { CircleAlert, RotateCcw, SquareArrowOutUpRight, X } from 'lucide-react'
import { useEffect, useRef } from 'react'

type ResumeNotice = {
    message: string
    workspaceId: string | null
} | null

export function AIPageNotices({
    statusNotice,
    resumeNotice,
    onDismissResumeNotice,
}: {
    statusNotice: string | null
    resumeNotice: ResumeNotice
    onDismissResumeNotice: () => void
}) {
    const dismissResumeNoticeRef = useRef(onDismissResumeNotice)

    useEffect(() => {
        dismissResumeNoticeRef.current = onDismissResumeNotice
    }, [onDismissResumeNotice])

    useEffect(() => {
        if (!resumeNotice) return

        const timeout = window.setTimeout(() => dismissResumeNoticeRef.current(), 3000)
        return () => window.clearTimeout(timeout)
    }, [resumeNotice])

    const visibleStatusNotice = statusNotice === 'Connection lost. Reconnecting…' ? null : statusNotice
    if (!visibleStatusNotice && !resumeNotice) return null

    return (
        <div className='pointer-events-none fixed bottom-52 right-4 z-50 grid w-[min(28rem,calc(100%-2rem))] gap-3'>
            {visibleStatusNotice ? (
                <div
                    role='alert'
                    aria-live='assertive'
                    aria-atomic='true'
                    className='pointer-events-auto flex items-start gap-3 rounded-2xl border border-ui-danger/30 bg-ui-panel/95 px-4 py-3.5 text-sm leading-5 text-ui-text shadow-xl backdrop-blur-xl'
                >
                    <CircleAlert aria-hidden='true' className='mt-0.5 h-4 w-4 shrink-0 text-ui-danger' />
                    <p className='min-w-0 flex-1'>{visibleStatusNotice}</p>
                </div>
            ) : null}

            {resumeNotice ? (
                <div role='status' aria-live='polite' aria-atomic='true' className='pointer-events-auto flex items-start justify-between gap-3 rounded-2xl border border-ui-success/30 bg-ui-panel/95 px-4 py-3.5 text-sm leading-5 text-ui-text shadow-xl backdrop-blur-xl'>
                    <div className='flex min-w-0 items-start gap-3'>
                        <RotateCcw className='mt-0.5 h-4 w-4 shrink-0 text-ui-success' />
                        <div className='min-w-0'>
                            <p>{resumeNotice.message}</p>
                            {resumeNotice.workspaceId ? (
                                <Link href={`/s/${resumeNotice.workspaceId}`} className='mt-2 inline-flex items-center gap-2 text-xs font-semibold text-ui-primary underline-offset-4 hover:underline'>
                                    Open repository
                                    <SquareArrowOutUpRight className='h-3.5 w-3.5' />
                                </Link>
                            ) : null}
                        </div>
                    </div>
                    <button
                        type='button'
                        onClick={onDismissResumeNotice}
                        className='grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ui-muted transition-colors hover:bg-ui-raised hover:text-ui-text'
                        aria-label='Dismiss resume notice'
                    >
                        <X className='h-4 w-4' />
                    </button>
                </div>
            ) : null}
        </div>
    )
}

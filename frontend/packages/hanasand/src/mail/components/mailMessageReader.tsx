'use client'

import { useState, type RefObject } from 'react'
import { ReaderControls } from './readerControls.js'
import { ReaderAttachments } from './readerAttachments.js'
import { buildMailFrameHtml, toolbarButton, withInlineAttachments } from './utils.js'
import type { MailMessage, MailOverview } from '../types.js'
import DmarcReportPreview, { reportAttachments } from './dmarcReport.js'
import { useMailMessageContent } from './useMailMessageContent.js'

type MessageContent = ReturnType<typeof useMailMessageContent>
type Action = 'archive' | 'trash' | 'read' | 'unread' | 'flag' | 'unflag' | 'junk' | 'ham' | 'restore'
type Props = {
    readingMessage: boolean
    reader: RefObject<HTMLElement | null>
    overview: MailOverview | null
    selectedMailboxId: string | null
    loading: boolean
    theme: 'light' | 'dark'
    selectedMessage: MailMessage | null
    content: MessageContent
    onRefresh: () => void
    onBack: () => void
    onReply: (action: 'reply' | 'replyAll' | 'forward') => void
    onAction: (messageId: string, action: Action) => void
}

export function MailMessageReader({
    readingMessage, reader, overview, loading, theme, selectedMessage, content, onBack, onReply, onAction, onRefresh,
}: Props) {
    const [light, setLight] = useState(false)
    return (
        <>
            {readingMessage && (
                <section ref={reader} data-mail-message-reader
                    className='min-w-0 overflow-y-auto rounded-lg border border-ui-border bg-ui-panel p-3 @3xl:min-h-0'>
                    {!selectedMessage && <button className={toolbarButton} onClick={onBack}>Back</button>}
                    {loading && <div role='status' className='px-2 py-6 text-xs text-ui-muted'>Loading message…</div>}
                    {!loading && !selectedMessage && <div className='rounded-lg border border-dashed border-ui-border px-4 py-8 text-xs text-ui-muted'>This message is unavailable. Return to the list or try opening it again.</div>}
                    {selectedMessage && overview && (
                        <ReaderControls key={overview.mailboxUser + ':' + selectedMessage.id}
                            message={selectedMessage} overview={overview} back={onBack} reply={onReply} action={onAction}
                            refresh={onRefresh} light={light} toggleLight={() => setLight(value => !value)}>
                            <ReaderAttachments message={selectedMessage} user={overview.mailboxUser} content={content} />
                            {reportAttachments(selectedMessage).map(attachment => <DmarcReportPreview key={`${overview.mailboxUser}:${selectedMessage.id}:${attachment.blobId}`} attachment={attachment} mailboxUser={overview.mailboxUser} reputation={content.currentAttachmentReputations.get(attachment.blobId)} checking={content.remoteContentPending} />)}

                            {selectedMessage.htmlBody ? (
                                <>
                                    <RemoteImages content={content} />
                                    <iframe
                                        title='HTML mail'
                                        style={{ colorScheme: light ? 'light' : theme, background: light ? 'white' : 'transparent' }}
                                        className='h-72 w-full shrink-0 rounded-lg border border-ui-border @3xl:min-h-40 @3xl:flex-1'
                                        sandbox='allow-popups allow-popups-to-escape-sandbox'
                                        srcDoc={light ? buildMailFrameHtml(content.currentRemoteHtml ?? withInlineAttachments(
                                            selectedMessage, overview.mailboxUser, content.currentInlineAttachmentUrls
                                        ), 'light', content.currentRemoteHtml ? content.safeRemoteImageUrls : []) : content.renderedHtml}
                                    />
                                </>
                            ) : selectedMessage.textBody ? (
                                <article style={light ? { background: 'white', color: '#111' } : undefined}
                                    className='min-w-0 whitespace-pre-wrap wrap-anywhere rounded-lg border border-ui-border p-4 text-sm'>
                                    {selectedMessage.textBody}
                                </article>
                            ) : null}
                        </ReaderControls>
                    )}
                </section>
            )}
        </>
    )
}

function RemoteImages({ content }: { content: MessageContent }) {
    if (content.remoteContentPending) return <span role='status'>Checking remote image safety…</span>
    if (content.remoteContentError) return <span role='status'>{content.remoteContentError}</span>
    if (!content.currentRemoteUrls.length) return null
    const count = content.safeRemoteImageUrls.length
    return <div className='flex flex-wrap items-center gap-2 rounded-lg bg-ui-raised p-3 text-xs text-ui-muted'>
        <span>{content.currentRemoteHtml ? 'Approved images loaded.' : 'Remote images are blocked by default.'}</span>
        {count > 0 && <button type='button' className={toolbarButton} onClick={() => {
            content.setRemoteHtmlOverride(content.currentRemoteHtml ? null : content.withApprovedRemoteImages())
        }}>{content.currentRemoteHtml ? 'Hide remote images' : 'Load approved images (' + count + ')'}</button>}
        {!content.currentRemoteHtml && count > 0 && <span>Loading external images may reveal your IP address.</span>}
    </div>
}

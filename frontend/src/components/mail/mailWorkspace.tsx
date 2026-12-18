'use client'

import { MailUiApiProvider, MailWorkspace as SharedMailWorkspace } from '@parent/packages/hanasand/src/mail'
import { mailUiApi } from './mailUiApi'

export default function MailWorkspace({ mailboxUser, mailboxId, messageId }: {
    mailboxUser?: string | null
    mailboxId?: string | null
    messageId?: string | null
}) {
    return (
        <MailUiApiProvider api={mailUiApi}>
            <SharedMailWorkspace
                mailboxUser={mailboxUser}
                initialMailboxId={mailboxId}
                initialMessageId={messageId}
            />
        </MailUiApiProvider>
    )
}

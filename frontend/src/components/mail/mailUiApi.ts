'use client'

import { readerApi } from '@/utils/mail/reader'

import type { MailUiApi } from '@parent/packages/hanasand/src/mail'
import * as client from '@/utils/mail/client'

type MailUiApiWithPreview = MailUiApi & Pick<typeof client, 'fetchMailImagePreview'>

export const mailUiApi = {
    ...readerApi,
    fetchMailOverview: client.fetchMailOverview,
    searchMail: client.searchMail,
    fetchMailRemoteContent: client.fetchMailRemoteContent,
    sendMail: client.sendMail,
    messageAction: client.messageAction,
    createMailbox: client.createMailbox,
    createFilter: client.createFilter,
    deleteFilter: client.deleteFilter,
    fetchMailBlob: client.fetchMailBlobResponse,
    fetchMailImagePreview: client.fetchMailImagePreview,
} satisfies MailUiApiWithPreview

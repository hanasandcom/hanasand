'use client'

import type { AIWorkbenchInitialData } from '@/components/ai/workbench/initialData'
import AIPageClient from './pageClient'

export default function AIWorkspaceClientLoader(props: AIWorkbenchInitialData & {
    mode: 'workspace'
}) {
    return <AIPageClient {...props} />
}

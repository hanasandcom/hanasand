import type {SandboxNetworkSummary} from '../types/session'
import type { NetworkRequestRow } from './ReportComponents'
import type { SiteNetwork } from '../SiteNetworkDetails'
import type { RunMetrics } from '../BrowserRunMetrics'

export type SiteEvent = {
    kind: 'A'|'AAAA'|'NS'|'Archived NS'|'MX'|'Certificate'|'Homepage'
    value: string
    date: string
    expiry?: string
    id?: string
    url?: string
}

export type BrowserReport = {
    domainContext?: {
        domain: string
        events?: SiteEvent[]
        checkedAt: string
        chosen: number | null
        facts: Array<{source: string; text: string; date?: string; url: string}>
    }
    registrations?: Array<{domain: string;organization: string|null;observedAt: string}>
    assessment?: string
    siteNetwork?: SiteNetwork
    runId?: string
    runs?: Array<{ id: string; startedAt: string; status: string }>
    target?: string
    finalUrl?: string
    exportedAt?: string
    evidenceEvents?: Array<{type?: string; text?: string; message?: string; level?: string; source?: string}>
    consoleEvents?: string[]
    providerConsoleEvents?: string[]
    status?: { metrics?: RunMetrics; run?: string; connection?: string; capacity?: { activeSessions?: number; maxSessions?: number; queuedSessions?: number; queuePosition?: number } }
    captures?: Array<{
        kind?: string
        label?: string
        url?: string
        title?: string
        capturedAt?: string
        reason?: string
        image?: string | null
        networkSummary?: Pick<SandboxNetworkSummary,'documents'|'documentsTruncated'|'downloads'|'domains'> & { recentRequests?: NetworkRequestRow[] }
        frameQuality?: { looksBlank?: boolean; visibleTextLength?: number; elementCount?: number }
        evidence?: { verdict?: string; sourceUrls?: string[]; textExcerpt?: string; sourceCode?: string }
    }>
    analystSummary?: {
        narrative?: string
        indicators?: string[]
        threatAssociations?: Array<{ name?: string; category?: string; confidence?: string; evidence?: string; source?: string }>
        urlTimeline?: Array<{ url?: string; capturedAt?: string; reason?: string; title?: string }>
    }
    analystReport?: {
        verdict?: string
        evidenceChecklist?: Record<string, number>
        providerReports?: Array<{ tool?: string; status?: string; verdict?: string; url?: string; vendorFlagged?: number; vendorTotal?: number; alertCount?: number; communityCommentCount?: number; communityComments?: string[]; communitySummary?: string; screenshotCaptured?: boolean; deobfuscatedCode?: string; signals?: string[]; threatAssociations?: Array<{ name?: string; confidence?: string; source?: string }>; error?: string }>
        networkEvidence?: Pick<SandboxNetworkSummary,'documents'|'documentsTruncated'> & {
            requests?: number
            responses?: number
            blockedOrFailed?: number
            contactedDomains?: string[]
            finalUrl?: string
            redirectChain?: string[]
            urlStates?: string[]
            peerSummary?: NetworkRequestRow[]
            downloads?: Array<{ id?: string; format?: string; at?: string; url?: string; fileName?: string; bytes?: number; sha256?: string; hashStatus?: string; virusTotal?: { status?: string; flagged?: number; total?: number; detail?: string } }>
            recentRequests?: NetworkRequestRow[]
        }
        scriptArtifacts?: Array<{ scriptId?: string; source?: string; sha256?: string; assessment?: string; summary?: string; indicators?: { domains?: string[]; ips?: string[]; urls?: string[] } }>
        resourceUrls?: string[]
        urlTimeline?: Array<{ url?: string; capturedAt?: string; reason?: string; title?: string }>
        indicators?: string[]
        threatAssociations?: Array<{ name?: string; category?: string; confidence?: string; evidence?: string; source?: string }>
        recommendedActions?: string[]
        markdown?: string
    }
}

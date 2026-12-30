'use client'

import fetchWithRetry from '@/utils/fetchWithRetry'

export default async function deleteVM(vmId: string, confirmation: string, preview = false): Promise<{ status: number, message: string }> {
    try {
        const response = await fetchWithRetry(`/api/backend/vm/${encodeURIComponent(vmId)}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ confirmation, ...(preview ? {preview:true} : {}) }),
            timeoutMs: 180000,
            retries: 0,
        })

        const payload = await response.json().catch(() => ({}))
        if (!response.ok) return { status: response.status, message: payload.error || 'Unable to schedule deletion. Try again.' }

        return { status: response.status, message: typeof payload.message === 'string' ? payload.message : 'VM deletion scheduled.' }
    } catch (error) {
        return {
            status: 500,
            message: error instanceof Error && /aborted|timed out/i.test(error.message)
                ? `The delete request timed out. Check ${vmId}'s status before trying again.`
                : `Unable to schedule ${vmId} for deletion. Please try again.`
        }
    }
}

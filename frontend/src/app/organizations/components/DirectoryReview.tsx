import { useRef, useState } from 'react'
import type { OrganizationMember } from '../types/organization'
import { compareDirectory } from '../model/compareDirectory'

export function DirectoryReview({ members }: { members: OrganizationMember[] }) {
    const [results, setResults] = useState<string[]>([])
    const request = useRef(0)
    async function review(file?: File) {
        const id = ++request.current
        setResults([])
        if (!file) return
        try {
            if (file.size > 2000000) throw new Error()
            const rows = compareDirectory(JSON.parse(await file.text()), members)
            if (request.current === id) setResults(rows.length ? rows : ['No differences found for these addresses.'])
        } catch {
            if (request.current === id) setResults(['Choose a complete SCIM Users list under 2 MB with one primary email and an active flag per user.'])
        }
    }
    return <details className='mb-4 text-sm'>
        <summary className='cursor-pointer font-semibold'>Review directory access</summary>
        <p className='my-2'>Compare a SCIM Users JSON export with this member list in your browser. No file is uploaded and no memberships change.</p>
        <input aria-label='SCIM Users JSON' accept='.json,application/json' type='file' onChange={event => void review(event.target.files?.[0])} />
        <ul aria-live='polite' className='mt-3 max-h-56 overflow-auto wrap-break-word'>{results.map((row, index) => <li key={index}>{row}</li>)}</ul>
    </details>
}

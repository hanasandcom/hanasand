import { readFile } from 'node:fs/promises'
import { NextResponse } from 'next/server'

export async function POST(request: Request) {
    const size = Number(request.headers.get('content-length'))
    if (!size || size > 8192) return new Response(null, {status: 400})
    const keys: unknown = await request.json().catch(() => null)
    if (!Array.isArray(keys) || keys.length > 100 || !keys.every(k => typeof k === 'string' && /^[a-f0-9]{64}$/.test(k))) {
        return new Response(null, {status: 400})
    }
    try {
        const content = await readFile(/* turbopackIgnore: true */ '/run/ti-research/publications.json', 'utf8')
        const notes = JSON.parse(content)
        return NextResponse.json(Object.fromEntries(keys.filter(k => notes[k]).map(k => [k, notes[k]])))
    } catch {
        return NextResponse.json({})
    }
}

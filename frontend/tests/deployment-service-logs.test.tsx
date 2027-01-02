import { expect, mock, test } from 'bun:test'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Services } from '../src/app/dashboard/deployments/data'

mock.module('next/navigation', () => ({
    usePathname: () => '/deployments', useSearchParams: () => new URLSearchParams(), useRouter: () => ({ refresh() {}, push() {} })
}))
mock.module('next/link', () => ({
    default: ({ href, children }: { href: string, children: ReactNode }) => createElement('a', { href }, children),
}))
mock.module('@/utils/ai/client', () => ({ aiClientRequest: async () => Response.json({}) }))

const { default: Center } = await import('../src/app/dashboard/deployments/center')

test('deployment history carries the service name into a safe logs search', () => {
    const services = {
        targets: [],
        sources: [],
        deployments: [{
            id: 'deployment-1', conversationId: 'chat-1', serviceName: 'api&hours=999', vmName: 'worker-1',
            status: 'healthy', updatedAt: '2026-12-30T10:00:00Z', events: [],
        }],
        releases: [],
        quota: null,
        ready: true,
    } as unknown as Services
    const html = renderToStaticMarkup(createElement(Center, services))

    expect(html).toContain('Service logs ↗')
    expect(html).toContain('href="/logs/search?service=api%26hours%3D999&amp;hours=1"')
    expect(html).toContain('href="/ai/chat-1"')
    expect(html).toContain('href="/vms/worker-1"')
})

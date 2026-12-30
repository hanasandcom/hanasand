import { operations } from '../src/app/developers/reference'
import { additionalRoutes } from '../src/app/developers/publicRoutes'
import { example, languages } from '../src/app/developers/examples'
import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()

test('developer reference is rendered from the canonical versioned contract', async () => {
    const page = await readFile(path.join(root, 'src/app/developers/page.tsx'), 'utf8')
    const openApiProxy = await readFile(path.join(root, 'src/app/api/openapi/ti/route.ts'), 'utf8')
    const openApiUpstream = await readFile(path.join(root, 'src/app/api/openapi/upstream.ts'), 'utf8')
    const copyButton = await readFile(path.join(root, 'src/app/developers/copyCodeButton.tsx'), 'utf8')
    const onboarding = await readFile(path.join(root, 'src/app/developers/apiKeyOnboarding.tsx'), 'utf8')

    expect(page).toContain('requestOpenApiDocument()')
    expect(page).toContain('openapi-typescript')
    expect(page).toContain('openapi-fetch')
    expect(page).not.toContain('const endpoints = [')
    expect(page).not.toContain('/api/ti/search')
    expect(page).toContain('<ApiKeyOnboarding server={server} />')
    expect(page).not.toContain('/contact?intent=api')
    expect(openApiUpstream).toContain('/v1/openapi.json')
    expect(openApiProxy).toContain('requestOpenApiDocument()')
    expect(openApiProxy).toContain('\'cache-control\': \'no-store, max-age=0\'')
    expect(openApiProxy).toContain('openapi_unavailable')
    expect(copyButton).toContain('copyTextToClipboard(value)')
    expect(copyButton).toContain('setCopied(true)')
    expect(onboarding).toContain('/api/organizations/${encodeURIComponent(organizationId)}/api-keys')
    expect(onboarding).not.toContain('/api/backend/organizations')
    expect(onboarding).toContain('Organization, API key, first request.')
    expect(onboarding).toContain('X-API-Key: ${secret || \'$HANASAND_API_KEY\'}')
    expect(onboarding).not.toContain('hsk_demo')
})

test('reference includes every method, resolves schemas and respects operation access', () => {
    const base = 'https://api.hanasand.com/api/v1'
    const contract = {
        info: { title: 'Fixture', version: '1' },
        paths: {
            '/actors': { get: { security: [{ ApiKey: [] }, { SessionBearer: [] }] }, patch: { security: [{ ApiKey: [] }] } },
            '/feed': { get: { security: [], parameters: [{ $ref: '#/components/parameters/Page' }] } },
        },
        components: { parameters: { Page: { name: 'page', in: 'query', schema: { default: 1 } } } },
    }
    const entries = operations(contract, base)
    expect(entries.map(item => item.method)).toEqual(['GET', 'PATCH', 'GET'])
    expect(entries.map(item => item.access)).toEqual(['API key or session', 'API key', 'Public'])
    expect(example(contract, entries[2], 'cURL')).toBe('curl -X GET "https://api.hanasand.com/api/v1/feed?page=1"')
    for (const item of [...entries, ...additionalRoutes(base)]) {
        for (const language of languages) {
            const request = example(contract, item, language)
            expect(request).toContain(item.base + item.path)
            expect(request.includes('HANASAND_API_KEY')).toBe(item.access.includes('API key'))
        }
    }
})

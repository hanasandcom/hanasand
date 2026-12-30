import type { Endpoint } from './reference'

const site = 'https://hanasand.com'
const anonymous = { access: 'Public', parameters: [], base: site, method: 'GET' }
const query = { type: 'object', required: ['query'], properties: { query: { type: 'string', minLength: 2, maxLength: 200, example: 'APT29' } } }

// Public handlers outside the intelligence OpenAPI document. Keep private and legacy routes out.
export function additionalRoutes(base: string): Endpoint[] {
    return [
        {
            ...anonymous, base, api: 'Threat intelligence', method: 'POST', path: '/ti/actor-intent',
            title: 'Identify the subject of a search', body: query,
            responses: { 200: { description: 'The target text, or null if no target was identified.' }, 400: { description: 'Invalid query.' } },
        },
        {
            ...anonymous, base, api: 'Threat intelligence', method: 'POST', path: '/ti/actor-match',
            title: 'Match an actor in the catalog', body: query,
            responses: {
                200: { description: 'An actors array of matching names. An empty array means no match.' },
                400: { description: 'Invalid query.' }, 503: { description: 'Catalog unavailable.' },
            },
        },
        {
            api: 'Event intake', base: 'https://api.hanasand.com', method: 'POST', path: '/mill',
            access: 'API key', title: 'Send security events', parameters: [],
            description: 'This writes a login event. Use a test organization. Send one event or wrap up to 5,000 events in an events array.',
            body: {
                required: ['timestamp'],
                example: { timestamp: 'NOW', event_type: 'authentication', action: 'login', outcome: 'success', user: { id: 'sample-user' }, source: { ip: '203.0.113.10', country: 'NO' } },
                properties: {
                    timestamp: { type: 'string', description: 'UTC event time in ISO 8601 format.' },
                    event_type: { type: 'string', example: 'authentication' }, action: { type: 'string', example: 'login' },
                    outcome: { type: 'string', example: 'success' }, user: { type: 'object' }, source: { type: 'object' },
                },
            },
            responses: {
                202: { description: 'Accepted. Save ingestion_id and check stored_events and dropped_events.' },
                400: { description: 'Invalid event.' }, 401: { description: 'Check the key and its scope.' }, 413: { description: 'Split the batch.' },
            },
        },
        {
            ...anonymous, api: 'Incident feed', path: '/api/public/incidents', title: 'Filter recent exposure claims',
            description: 'Filter by company, actor or date. A mention is a claim, not confirmation of a breach.',
            parameters: ['limit', 'offset', 'q', 'company', 'actor', 'category', 'size', 'country', 'from', 'to'].map(name => ({
                name, in: 'query', schema: name === 'limit' || name === 'offset' ? { type: 'integer', example: name === 'limit' ? 10 : 0 } : { type: 'string' },
            })),
            responses: { 200: { description: 'Public incident feed.' }, 503: { description: 'Feed unavailable. Check Retry-After.' } },
        },
        {
            ...anonymous, api: 'Password checks', method: 'POST', path: '/api/pwned', title: 'Check a hash prefix',
            description: 'Only send the first five hexadecimal characters of the SHA-1 digest. Keep the password and full hash on your device.',
            body: { required: ['prefix'], properties: { prefix: { type: 'string', example: 'ABCDE', minLength: 5, maxLength: 5 } } },
            responses: {
                200: { description: 'Binary range (application/vnd.hanasand.pwned-prefix). Compare locally.' },
                400: { description: 'Invalid prefix.' }, 503: { description: 'Range unavailable.' },
            },
        },
        {
            ...anonymous, api: 'Service status', path: '/api/status', title: 'Check service health',
            parameters: [
                { name: 'summary', in: 'query', schema: { type: 'boolean', example: true }, description: 'Request a short status report.' },
                { name: 'history', in: 'query', schema: { type: 'boolean' }, description: 'Include status history.' },
                { name: 'incident', in: 'query', schema: { type: 'string' }, description: 'Incident identifier.' },
            ],
            responses: { 200: { description: 'Service health, monitoring state and individual checks.' } },
        },
        ...[base, site].map(origin => ({
            ...anonymous, api: 'OpenAPI', base: origin, path: origin === site ? '/api/openapi/ti' : '/openapi.json',
            title: origin === site ? 'Download the current intelligence schema' : 'Download the full intelligence contract',
            responses: { 200: { description: 'OpenAPI document in JSON format.' } },
        })),
    ]
}

type Schema = Record<string, unknown>

const string = (extra: Schema = {}): Schema => ({ type: 'string', ...extra })
const number = (extra: Schema = {}): Schema => ({ type: 'number', ...extra })
const integer = (extra: Schema = {}): Schema => ({ type: 'integer', ...extra })
const boolean = (extra: Schema = {}): Schema => ({ type: 'boolean', ...extra })
const stringArray = (extra: Schema = {}): Schema => ({ type: 'array', items: string(), ...extra })
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` })
const object = (properties: Record<string, Schema>, required: string[] = []): Schema => ({ type: 'object', additionalProperties: false, properties, ...(required.length ? { required } : {}) })
const dateTime = (): Schema => string({ format: 'date-time' })
const confidence = (): Schema => number({ minimum: 0, maximum: 1 })
const nullableString = (): Schema => ({ type: ['string', 'null'] })

const errorResponses = {
    '400': { $ref: '#/components/responses/BadRequest' },
    '401': { $ref: '#/components/responses/Unauthorized' },
    '403': { $ref: '#/components/responses/Forbidden' },
    '429': { $ref: '#/components/responses/RateLimited' },
    '500': { $ref: '#/components/responses/InternalError' },
    '503': { $ref: '#/components/responses/Unavailable' },
}

const paginationParameters = ['Query', 'Limit', 'Page', 'Cursor'].map(name => ({ $ref: `#/components/parameters/${name}` }))

const resourceDefinitions = {
    '/actors': ['Actor', 'List threat actors', 'listActors'],
    '/aliases': ['ActorAlias', 'List alternative names for threat actors', 'listActorAliases'],
    '/incidents': ['Incident', 'List reported security incidents', 'listIncidents'],
    '/findings': ['Finding', 'List findings extracted from source reports', 'listFindings'],
    '/evidence': ['EvidenceLink', 'List source records supporting actors, incidents, and findings', 'listEvidence'],
    '/sources': ['Source', 'List sources', 'listSources'],
    '/validations': ['Validation', 'List checks against supporting or contradicting reports', 'listValidations'],
    '/alerts': ['Alert', 'List organization alerts', 'listAlerts'],
    '/evaluation': ['EvaluationLabel', 'List extraction accuracy assessments', 'listEvaluationLabels'],
    '/timeliness': ['Timeliness', 'List collection and processing times', 'listTimeliness'],
} as const

const schemas: Record<string, Schema> = {
    ErrorDetail: object({ code: string(), message: string(), requestId: string() }, ['code', 'message', 'requestId']),
    ErrorEnvelope: object({ error: ref('ErrorDetail') }, ['error']),
    Pagination: object({ page: integer({ minimum: 1 }), totalPages: integer({ minimum: 0 }), nextPage: { type: ['integer', 'null'], minimum: 1, description: 'Next page number, or null when there are no more pages.' }, limit: integer({ minimum: 1, maximum: 100 }), total: integer({ minimum: 0 }), nextCursor: { ...nullableString(), deprecated: true, description: 'Legacy pagination. Use nextPage instead.' } }, ['page', 'limit', 'total', 'totalPages', 'nextPage', 'nextCursor']),
    Meta: object({ requestId: string(), organizationId: string({ description: 'Organization that owns the API key, when applicable.' }) }, ['requestId']),
    SearchRequest: object({ query: string({ minLength: 2, maxLength: 200, example: 'APT29' }) }, ['query']),
    BatchSearchRequest: object({ queries: { type: 'array', minItems: 1, maxItems: 25, items: string({ minLength: 2, maxLength: 200 }), example: ['APT29', 'CVE-2024-3094'] } }, ['queries']),
    Activity: object({
        date: string(), title: string(), detail: string(), confidence: confidence(), sourceIds: stringArray(), url: string({ format: 'uri' }), claimType: string(), victimName: string(), affectedSectors: stringArray(), countries: stringArray(), impact: string(), firstReportedAt: dateTime(), lastReportedAt: dateTime(), publisherCount: integer({ minimum: 0 }), corroboratingSourceIds: stringArray(), contradictingSourceIds: stringArray(), assertionKind: string(), reviewState: string(), corroborationState: string(), observationSummary: string(),
    }, ['date', 'title', 'detail', 'confidence', 'sourceIds']),
    Target: object({ sector: string(), regions: stringArray(), rationale: string(), confidence: confidence() }, ['sector', 'regions', 'rationale', 'confidence']),
    Ttp: object({ sourceIds: stringArray(), reviewState: string(), name: string(), attackId: string(), tactic: string(), detail: string(), confidence: confidence(), extractionMethod: string({ maxLength: 120 }), extractorVersion: string({ maxLength: 120 }) }, ['name', 'tactic', 'detail', 'confidence']),
    Dataset: object({ name: string(), type: string({ enum: ['clear_web', 'public_channel', 'darknet_metadata', 'vendor_report', 'stix_export'] }), coverage: string(), status: string({ enum: ['available', 'planned', 'metadata_only'] }), url: string({ format: 'uri' }) }, ['name', 'type', 'coverage', 'status']),
    SearchSource: object({ id: string(), name: string(), type: string(), provenance: string(), url: string({ format: 'uri' }), captureId: string(), sourceRequestId: string(), sourceFamily: string(), parserStatus: string(), reportDate: dateTime(), lastCollectedAt: dateTime() }, ['id', 'name', 'type', 'provenance']),
    ActorIntelligence: object({
        attributionEvidence: object({sourceId:string(),sourceName:string(),provenance:string(),reportDate:dateTime()}),
        cooperation: {type:'array',items:object({kind:string(),sourceIds:stringArray()})},
        actorClass: string(), attribution: string(), firstSeen: dateTime(), lastSeen: dateTime(), motivation: stringArray(), malwareTools: stringArray(), campaigns: stringArray(), infrastructure: stringArray(), targetSectors: stringArray(), geographies: stringArray(), confidence: confidence(), confidenceReasoning: stringArray(), sourceProvenance: stringArray() }),
    WatchlistCandidate: object({ kind: string({ enum: ['company', 'domain', 'vendor'] }), value: string(), reason: string(), confidence: confidence() }, ['kind', 'value', 'reason']),
    Actionability: object({ schemaVersion: string({ const: 'ti.query.actionability.v1' }), alertDisposition: string({ enum: ['ready_for_alert_review', 'watchlist_required', 'case_ready', 'not_alertable', 'needs_enrichment'] }), shouldAlert: boolean(), rationale: string(), watchlistCandidates: { type: 'array', items: ref('WatchlistCandidate') } }),
    SearchResult: object({
        actorRelationships:{type:'array',items:object({from:string(),to:string(),relation:string(),captureIds:stringArray()})},
        query: string(), queryKind: string({ enum: ['actor', 'domain', 'cve', 'indicator', 'organization', 'free_text'] }), generatedAt: dateTime(), mode: string({ enum: ['scraper', 'seeded', 'live_search', 'unavailable'] }), cacheStatus: string({ enum: ['hit', 'miss'] }), status: string({ enum: ['queued', 'searching', 'partial', 'ready', 'metadata_review', 'blocked_unsafe_target', 'needs_source_activation'] }), runId: string(), refreshAfterSeconds: integer({ minimum: 0 }), summary: string(), confidence: confidence(), lastSeen: string(), aliases: stringArray(), recentActivity: { type: 'array', items: ref('Activity') }, targets: { type: 'array', items: ref('Target') }, ttps: { type: 'array', items: ref('Ttp') }, datasets: { type: 'array', items: ref('Dataset') }, sources: { type: 'array', items: ref('SearchSource') }, notes: stringArray(), actorIntelligence: ref('ActorIntelligence'), actionability: ref('Actionability'),
    }, ['query', 'generatedAt', 'mode', 'summary', 'confidence', 'aliases', 'recentActivity', 'targets', 'ttps', 'datasets', 'sources', 'notes']),
    BatchSuccess: object({ query: string(), status: string({ const: 'ok' }), result: ref('SearchResult') }, ['query', 'status', 'result']),
    BatchFailure: object({ query: string(), status: string({ const: 'error' }), error: ref('ErrorDetail') }, ['query', 'status', 'error']),
    BatchSearchResponse: object({ generatedAt: dateTime(), count: integer({ minimum: 1, maximum: 25 }), partial: boolean(), results: { type: 'array', items: { oneOf: [ref('BatchSuccess'), ref('BatchFailure')] } } }, ['generatedAt', 'count', 'partial', 'results']),
    Actor: object({ id: string(), canonicalName: string(), normalizedName: string(), actorType: string(), aliases: stringArray(), confidence: confidence(), firstSeenAt: dateTime(), lastSeenAt: dateTime(), evidenceCount: integer({ minimum: 0 }), sourceIds: stringArray(), captureIds: stringArray(), reviewState: string(), updatedAt: dateTime() }, ['id', 'canonicalName', 'aliases', 'confidence', 'sourceIds', 'captureIds']),
    ActorAlias: object({ id: string(), actorProfileId: string(), alias: string(), normalizedAlias: string(), confidence: confidence(), firstSeenAt: dateTime(), lastSeenAt: dateTime(), evidenceCount: integer({ minimum: 0 }), sourceIds: stringArray(), updatedAt: dateTime() }, ['id', 'actorProfileId', 'alias', 'normalizedAlias', 'confidence', 'sourceIds']),
    ActorAttributionProvenance: object({
        promptVersion: string({ maxLength: 200 }), responseSchemaVersion: string({ maxLength: 200 }), evidenceProjectionSchema: string({ maxLength: 200 }), reviewedAt: dateTime(),
    }),
    IncidentActorAttribution: object({
        externalId: string({ maxLength: 200 }), catalogId: string({ maxLength: 200 }), canonicalName: string({ maxLength: 200 }), aliases: { type: 'array', maxItems: 100, items: string({ maxLength: 200 }) }, supportingEvidenceCount: integer({ minimum: 0, maximum: 100 }), provenance: ref('ActorAttributionProvenance'),
    }, ['canonicalName', 'aliases', 'provenance']),
    ModelRuntimeIdentity: object({
        status: string({ const: 'completed' }), provider: string({ maxLength: 200 }), model: string({ maxLength: 200 }),
    }, ['status', 'provider', 'model']),
    IncidentAutomaticReview: object({
        configuredModelVersion: string({ maxLength: 200 }), runtimeIdentity: ref('ModelRuntimeIdentity'), promptVersion: string({ maxLength: 200 }), responseSchemaVersion: string({ maxLength: 200 }), evidenceProjectionSchema: string({ maxLength: 200 }), linkedEvidenceCount: integer({ minimum: 0, maximum: 100_000 }), linkedSourceCount: integer({ minimum: 0, maximum: 100_000 }), linkedIndependentSourceCount: integer({ minimum: 0, maximum: 100_000 }), reviewedAt: dateTime(), action: string({ enum: ['confirm', 'reject', 'mark_contradicted', 'mark_needs_review'] }), claimValidity: string({ enum: ['supported', 'invalid', 'contradicted', 'uncertain'] }), confidence: confidence(),
    }, ['configuredModelVersion']),
    Incident: object({ id: string({ maxLength: 200 }), title: string({ maxLength: 500 }), summary: string({ maxLength: 4000 }), firstSeenAt: dateTime(), confidence: confidence(), assertionKind: string({ const: 'inferred' }), reviewState: string({ maxLength: 100 }), actorAttribution: { oneOf: [ref('IncidentActorAttribution'), { type: 'null' }] }, automaticReview: ref('IncidentAutomaticReview'), extractorVersion: string({ maxLength: 200 }) }, ['id', 'title', 'summary', 'assertionKind', 'reviewState', 'actorAttribution']),
    FindingValue: object({ title: string(), summary: string(), type: string(), value: string(), normalizedValue: string(), company: string(), victim: string(), datasetType: string() }),
    Finding: object({ id: string(), claimType: string(), subjectType: string(), subjectId: string(), value: ref('FindingValue'), summary: string(), confidence: confidence(), evidenceStage: string(), extractionMethod: string(), extractorVersion: string(), reviewState: string(), corroborationState: string(), sourceCount: integer({ minimum: 0 }), evidenceCount: integer({ minimum: 0 }), firstSeenAt: dateTime(), lastSeenAt: dateTime(), sourceIds: stringArray(), captureIds: stringArray(), uncertaintyReasons: stringArray(), legalHold: boolean(), retentionClass: string(), createdAt: dateTime(), updatedAt: dateTime() }, ['id', 'claimType', 'subjectType', 'subjectId', 'value', 'summary', 'confidence', 'reviewState', 'sourceIds', 'captureIds']),
    EvidenceLink: object({ id: string(), captureId: string(), subjectType: string(), subjectId: string(), relationship: string(), confidence: confidence(), extractorVersion: string(), createdAt: dateTime() }, ['id', 'captureId', 'subjectType', 'subjectId', 'relationship', 'confidence']),
    OperatingMode: object({ accessMethod: string(), metadataOnly: boolean(), approvalState: string(), policyVersion: string() }, ['accessMethod', 'metadataOnly', 'approvalState']),
    Publisher: object({ name: string(), country: string(), homepage: string({ format: 'uri' }), trustBasis: string() }, ['name']),
    Collection: object({ cadenceSeconds: integer({ minimum: 0 }), freshnessTargetSeconds: integer({ minimum: 0 }), lastSeenAt: dateTime(), createdAt: dateTime(), updatedAt: dateTime() }, ['cadenceSeconds']),
    Source: object({ id: string(), name: string(), type: string(), status: string(), risk: string(), trustScore: confidence(), language: string(), tags: stringArray(), url: string({ format: 'uri' }), urlHash: string(), locatorRedacted: boolean(), operatingMode: ref('OperatingMode'), publisher: ref('Publisher'), collection: ref('Collection') }, ['id', 'name', 'type', 'status', 'risk', 'trustScore', 'tags', 'urlHash', 'locatorRedacted', 'operatingMode', 'collection']),
    Validation: object({ id: string(), captureId: string(), incidentId: string(), claimId: string(), validationType: string(), status: string({ enum: ['supported', 'partially_supported', 'unconfirmed', 'contradicted'] }), referenceUrl: string({ format: 'uri' }), referencePublishedAt: dateTime(), matchedAt: dateTime(), notes: string(), updatedAt: dateTime() }, ['id', 'validationType', 'status', 'referenceUrl', 'matchedAt']),
    AlertEvidence: object({ captureIds: stringArray(), sourceIds: stringArray(), evidenceCount: integer({ minimum: 0 }), sourceCount: integer({ minimum: 0 }), metadataOnly: boolean() }, ['captureIds', 'sourceIds', 'evidenceCount', 'sourceCount', 'metadataOnly']),
    Alert: object({ id: string(), incidentId: string(), actor: string(), victim: string(), assertionKind: string(), observedMatchSummary: string(), summary: string(), severity: string(), confidence: confidence(), reviewState: string(), workflowState: string(), deliveryState: string(), sourceFamily: string(), firstSeenAt: dateTime(), lastSeenAt: dateTime(), alertedAt: dateTime(), deliveredAt: dateTime(), evidence: ref('AlertEvidence') }, ['id', 'assertionKind', 'reviewState', 'evidence']),
    Scalar: { type: ['string', 'number', 'boolean', 'null'] },
    EvaluationLabel: object({ id: string(), captureId: string(), incidentId: string(), entityId: string(), indicatorId: string(), claimId: string(), labelType: string(), expectedValue: ref('Scalar'), observedValue: ref('Scalar'), outcome: string(), labeledBy: string(), labelingMethod: string(), independentFromExtractor: boolean(), labeledAt: dateTime(), datasetSplit: string({ enum: ['train', 'validation', 'test', 'unassigned'] }), notes: string(), updatedAt: dateTime() }, ['id', 'labelType', 'outcome', 'labeledBy', 'labelingMethod', 'labeledAt', 'datasetSplit']),
    Latencies: object({ publicationToCollectionSeconds: number(), collectionToProcessingSeconds: number(), processingToVisibilitySeconds: number(), reportToVisibilitySeconds: number(), visibilityToAlertSeconds: number(), reportToAlertSeconds: number() }),
    Timeliness: object({ id: string(), sourceId: string(), captureId: string(), incidentId: string(), firstReportedAt: dateTime(), reportedAt: dateTime(), firstReportedKind: string(), publishedAt: dateTime(), collectedAt: dateTime(), processedAt: dateTime(), firstVisibleAt: dateTime(), alertCreatedAt: dateTime(), deliveryAttemptedAt: dateTime(), deliveredAt: dateTime(), latencies: ref('Latencies'), timestampAnomalies: stringArray(), updatedAt: dateTime() }, ['id', 'sourceId', 'captureId', 'incidentId', 'timestampAnomalies']),
}

for (const [schemaName] of Object.values(resourceDefinitions)) {
    const responseName = `${schemaName}Collection`
    schemas[responseName] = object({ data: { type: 'array', items: ref(schemaName) }, pagination: ref('Pagination'), meta: ref('Meta') }, ['data', 'pagination', 'meta'])
}

schemas.DeliveryResponse = { oneOf: [ref('TimelinessCollection'), object({ generatedAt: dateTime(), summary: object({ recordCount: integer(), needsReportCount: integer(), unresolvedReferenceCount: integer(), criticalThreshold: integer({ const: 10 }), status: string({ enum: ['ok', 'critical'] }) }) })] }

const paths: Record<string, unknown> = {
    '/feed': {
        get: {
            operationId: 'getThreatFeed',
            summary: 'Page through recent global threat incidents',
            description: 'Returns 25 newest available incidents per page. Anonymous visitors receive at most 100 results. Signed-in users receive 500 results, with active feedResults entitlements supporting 1,000, 2,000, 5,000, or 10,000 results.',
            security: [],
            parameters: [{ $ref: '#/components/parameters/Page' }],
            responses: { '200': jsonResponse('Threat feed page', ref('ThreatFeedResponse')), ...errorResponses },
        },
    },
    '/ti/search': {
        post: {
            operationId: 'searchThreatIntelligence',
            summary: 'Search public threat intelligence',
            description: 'Search without an API key. Rate limits apply.',
            security: [],
            requestBody: { required: true, content: { 'application/json': { schema: ref('SearchRequest') } } },
            responses: { '200': jsonResponse('Search result', ref('SearchResult')), ...errorResponses },
        },
    },
    '/ti/search/batch': {
        post: {
            operationId: 'batchSearchThreatIntelligence',
            summary: 'Search up to 25 unique queries',
            description: 'Requires an API key or authenticated session. Returns HTTP 207 if any query fails; each result contains either the search result or an error.',
            security: protectedSecurity(),
            requestBody: { required: true, content: { 'application/json': { schema: ref('BatchSearchRequest') } } },
            responses: { '200': jsonResponse('All searches completed', ref('BatchSearchResponse')), '207': jsonResponse('One or more searches failed', ref('BatchSearchResponse')), ...errorResponses },
        },
    },
}

schemas.ThreatFeedAccess = object({ authenticated: boolean(), maxResults: integer(), loginRequired: boolean(), upgradeRequired: boolean(), contactRequired: boolean() }, ['authenticated', 'maxResults', 'loginRequired'])
schemas.ThreatFeedResponse = object({
    data: { type: 'array', items: ref('Incident') },
    pagination: object({
        page: integer(), limit: integer({ const: 25 }), total: integer(), totalPages: integer(),
        nextPage: { type: ['integer', 'null'] }, nextCursor: { type: 'null', deprecated: true },
    }, ['page', 'limit', 'total', 'totalPages', 'nextPage', 'nextCursor']),
    access: ref('ThreatFeedAccess'),
}, ['data', 'pagination', 'access'])

for (const [path, [schemaName, summary, operationId]] of Object.entries(resourceDefinitions)) {
    paths[path] = {
        get: {
            operationId,
            summary,
            ...(path === '/alerts' ? { description: 'Returns alerts for the organization that owns the API key.' } : {}),
            security: path === '/alerts' ? [{ ApiKey: [] }] : protectedSecurity(),
            parameters: path === '/timeliness' ? [...paginationParameters, { $ref: '#/components/parameters/DeliverySummary' }] : paginationParameters,
            responses: { '200': jsonResponse(`${schemaName} page`, path === '/timeliness' ? ref('DeliveryResponse') : ref(`${schemaName}Collection`)), ...errorResponses },
        },
    }
}

export const publicTiOpenApi = {
    openapi: '3.1.0',
    info: {
        title: 'Hanasand Public Intelligence API',
        version: '1.1.0',
    },
    servers: [{ url: 'https://api.hanasand.com/api/v1', description: 'Production' }],
    tags: [{ name: 'Search' }, { name: 'Intelligence' }],
    paths,
    components: {
        parameters: {
            DeliverySummary: { name: 'summary', in: 'query', schema: { type: 'boolean' }, description: 'Return the global delivery backlog summary instead of records. needsReportCount > 10 is critical.' },
            Query: { name: 'q', in: 'query', description: 'Filter by text, ignoring case.', schema: string({ maxLength: 200 }) },
            Limit: { name: 'limit', in: 'query', description: 'Number of records per page.', schema: integer({ minimum: 1, maximum: 100, default: 50 }) },
            Page: { name: 'page', in: 'query', description: 'Page number, starting at 1. Do not combine with cursor.', schema: integer({ minimum: 1, default: 1, example: 2 }) },
            Cursor: { name: 'cursor', in: 'query', deprecated: true, description: 'Legacy record offset. Use page for new integrations. Do not combine with page.', schema: string({ pattern: '^\\d+$', example: '50' }) },
        },
        securitySchemes: {
            ApiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key', description: 'Organization API key. Access and rate limits depend on its allowed routes. Batch search allows 1 request/second, 12/minute, 120/hour, and 1,000/day.' },
            SessionBearer: { type: 'http', scheme: 'bearer', bearerFormat: 'session-token' },
            SessionId: { type: 'apiKey', in: 'header', name: 'id', description: 'Session identifier required together with SessionBearer.' },
        },
        schemas,
        responses: {
            BadRequest: jsonResponse('Invalid input', ref('ErrorEnvelope')),
            Unauthorized: jsonResponse('Missing or invalid credentials', ref('ErrorEnvelope')),
            Forbidden: jsonResponse('Credential scope does not permit this operation', ref('ErrorEnvelope')),
            RateLimited: { ...jsonResponse('Rate limit exceeded', ref('ErrorEnvelope')), headers: { 'Retry-After': { schema: integer({ minimum: 1 }) }, 'X-Rate-Limit-Remaining': { schema: integer({ minimum: 0 }) }, 'X-Request-Id': { schema: string() } } },
            InternalError: jsonResponse('Unexpected request processing failure', ref('ErrorEnvelope')),
            Unavailable: jsonResponse('Upstream intelligence service unavailable', ref('ErrorEnvelope')),
        },
    },
} as const

function protectedSecurity() { return [{ ApiKey: [] }, { SessionBearer: [], SessionId: [] }] }
function jsonResponse(description: string, schema: Schema) { return { description, headers: { 'X-Request-Id': { schema: string() }, 'Cache-Control': { schema: string({ const: 'no-store, max-age=0' }) } }, content: { 'application/json': { schema } } } }

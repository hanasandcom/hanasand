export type Schema = {
    $ref?: string
    type?: string | string[]
    description?: string
    required?: string[]
    properties?: Record<string, Schema>
    items?: Schema
    example?: unknown
    default?: unknown
    minimum?: number
    maximum?: number
    minLength?: number
    maxLength?: number
    minItems?: number
    maxItems?: number
    enum?: unknown[]
}

type Content = { 'application/json'?: { schema?: Schema } }
type Result = { $ref?: string, description?: string, content?: Content }
type Parameter = { $ref?: string, name?: string, in?: string, schema?: Schema, description?: string, required?: boolean }
type Security = Record<string, unknown>[]
type Operation = {
    operationId?: string
    summary?: string
    description?: string
    security?: Security
    parameters?: Parameter[]
    requestBody?: { content?: Content }
    responses?: Record<string, Result>
}

const methods = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'] as const

export type Contract = {
    info: { title: string, version: string }
    servers?: { url: string }[]
    security?: Security
    paths: Record<string, Partial<Record<typeof methods[number], Operation>> & { parameters?: Parameter[] }>
    components?: {
        securitySchemes?: { ApiKey?: { name?: string } }
        responses?: Record<string, Result>
        parameters?: Record<string, Parameter>
        schemas?: Record<string, Schema>
    }
}

export type Endpoint = {
    api: string
    method: string
    base: string
    path: string
    title: string
    description?: string
    access: string
    parameters: Parameter[]
    body?: Schema
    responses: Record<string, Result>
}

function resolve<T extends { $ref?: string }>(value: T, collection?: Record<string, T>) {
    return collection?.[value.$ref?.split('/').pop() ?? ''] ?? value
}

export function schemaFor(contract: Contract, value: Schema) {
    return resolve(value, contract.components?.schemas)
}

function access(security: Security) {
    if (!security.length || security.some(choice => !Object.keys(choice).length)) return 'Public'
    const names = security.flatMap(choice => Object.keys(choice))
    if (!names.includes('ApiKey')) return 'Session'
    return names.some(name => name.startsWith('Session')) ? 'API key or session' : 'API key'
}

export function operations(contract: Contract, base: string): Endpoint[] {
    return Object.entries(contract.paths).flatMap(([path, item]) => methods.flatMap(verb => {
        const op = item[verb]
        if (!op) return []
        const responses = Object.entries(op.responses ?? {}).map(([status, result]) =>
            [status, resolve(result, contract.components?.responses)])
        return [{
            api: 'Threat intelligence', base, path, method: verb.toUpperCase(),
            title: op.summary ?? op.operationId ?? path, description: op.description,
            access: access(op.security ?? contract.security ?? []),
            parameters: [...item.parameters ?? [], ...op.parameters ?? []].map(param => resolve(param, contract.components?.parameters)),
            body: op.requestBody?.content?.['application/json']?.schema,
            responses: Object.fromEntries(responses),
        }]
    }))
}

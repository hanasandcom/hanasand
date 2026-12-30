import { schemaFor, type Contract, type Endpoint } from './reference'
import { eventExample } from './eventExample'

export const languages = ['cURL', 'JavaScript', 'Python'] as const
export type Language = typeof languages[number]

export function example(contract: Contract, endpoint: Endpoint, language: Language) {
    const { method, base, path, parameters, body } = endpoint
    const intake = path === '/mill'
    if (intake && language === 'cURL') return eventExample
    const query = new URLSearchParams()
    for (const param of parameters) {
        if (param.in !== 'query' || !param.name) continue
        const value = param.schema?.default ?? param.schema?.example
        if (value !== undefined) query.set(param.name, String(value))
    }
    const url = base + path + (query.size ? '?' + query : '')
    const data = body && schemaFor(contract, body)
    const payload = data && JSON.stringify(data.example ?? Object.fromEntries(
        Object.entries(data.properties ?? {}).map(([key, field]) => [key, schemaFor(contract, field).example])
    ))
    const key = endpoint.access.includes('API key')
    const header = contract.components?.securitySchemes?.ApiKey?.name ?? 'X-API-Key'
    const binary = path === '/api/pwned'
    const lines = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join('\n')
    if (language === 'Python') {
        const json = intake ? payload?.replace('"NOW"', 'datetime.now(timezone.utc).isoformat()') : payload
        return lines(key && 'import os', intake && 'from datetime import datetime, timezone', 'import requests\n',
            'response = requests.request(', `    "${method}", "${url}",`,
            key && `    headers={"${header}": os.environ["HANASAND_API_KEY"]},`,
            json && `    json=${json},`, '    timeout=30,', ')', 'response.raise_for_status()',
            binary ? 'data = response.content' : 'print(response.json())')
    }
    if (language === 'JavaScript') {
        const json = intake ? payload?.replace('"NOW"', 'new Date().toISOString()') : payload
        return lines(`const response = await fetch("${url}", {`, `  method: "${method}",`,
            (key || !!payload) && '  headers: {', key && `    "${header}": process.env.HANASAND_API_KEY,`,
            payload && '    "Content-Type": "application/json",', (key || !!payload) && '  },',
            json && `  body: JSON.stringify(${json}),`, '})', 'if (!response.ok) throw new Error(String(response.status))',
            binary ? 'const data = await response.arrayBuffer()' : 'console.log(await response.json())')
    }
    return [`curl -X ${method} "${url}"`, key && `  -H "${header}: $HANASAND_API_KEY"`,
        payload && '  -H "Content-Type: application/json"', payload && `  --data '${payload}'`,
        binary && '  -o range.bin'].filter(Boolean).join(' ' + String.fromCharCode(92) + '\n')
}

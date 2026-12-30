import { schemaFor, type Contract, type Schema } from './reference'

export function Fields({ contract, schema, depth = 0 }: { contract: Contract, schema: Schema, depth?: number }) {
    const parent = schemaFor(contract, schema)
    const record = parent.items ? schemaFor(contract, parent.items) : parent
    if (!record.properties || depth > 5) return <code>{record.type ?? schema.$ref?.split('/').pop() ?? 'JSON'}</code>
    return (
        <dl className='divide-y divide-ui-border'>
            {Object.entries(record.properties).map(([name, raw]) => {
                const field = schemaFor(contract, raw)
                const details = field.items ? schemaFor(contract, field.items) : field
                const min = field.minimum ?? field.minLength ?? field.minItems
                const max = field.maximum ?? field.maxLength ?? field.maxItems
                const notes = [field.description, min !== undefined && 'Min ' + min, max !== undefined && 'Max ' + max,
                    field.default !== undefined && 'Default ' + JSON.stringify(field.default),
                    field.example !== undefined && 'Example ' + JSON.stringify(field.example), field.enum?.join(', ')].filter(Boolean)
                return (
                    <div key={name} className='py-3 text-sm wrap-anywhere'>
                        <dt className='flex flex-wrap items-center gap-2'>
                            <code className='font-semibold'>{name}</code>
                            <span className='text-xs text-ui-muted'>{[field.type ?? 'object'].flat().join(' | ')}</span>
                            {record.required?.includes(name) && <span className='text-xs text-ui-danger'>Required</span>}
                        </dt>
                        <dd className='text-ui-muted'>
                            {notes.length > 0 && <p className='mt-1 text-xs leading-5'>{notes.join(' · ')}</p>}
                            {details.properties && depth < 5 && (
                                <details className='mt-2 border-l border-ui-border pl-3'>
                                    <summary className='cursor-pointer text-xs'>Show fields</summary>
                                    <Fields contract={contract} schema={field} depth={depth + 1} />
                                </details>
                            )}
                        </dd>
                    </div>
                )
            })}
        </dl>
    )
}

export const stacks = {
    empty: { title: 'Clean Ubuntu', services: [] },
    app: { title: 'Node.js and Nginx', services: ['nodejs','nginx'] },
    container: { title: 'Docker', services: ['docker'] },
    database: { title: 'PostgreSQL and Redis', services: ['postgresql','redis'] },
}
export type Stack = keyof typeof stacks
export type Size = { cpu: string, memory: string, disk: string }

export function readTemplate(text: string): { stack: Stack, size: Size } {
    const input = JSON.parse(text)
    if (input?.schema !== 'hanasand-ubuntu-24.04-v1' || typeof input.stack !== 'string'
        || !Object.hasOwn(stacks, input.stack)) throw Error('Unsupported template')
    const { cpu, memory, disk } = input.size
    if (![cpu,memory,disk].every(x=>typeof x === 'string' && /^[1-9]\d{0,3}$/.test(x))
        || Number(cpu)>32 || Number(memory)>128 || Number(disk)<20 || Number(disk)>1024) throw Error('Invalid size')
    return { stack: input.stack, size: { cpu, memory, disk } }
}

export function templateLink(stack: Stack, size: Size) {
    return 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify({
        schema: 'hanasand-ubuntu-24.04-v1', stack, size,
    }))
}

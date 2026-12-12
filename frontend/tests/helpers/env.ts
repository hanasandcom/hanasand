export function setEnvironmentVariable(name: string, value: string | undefined): void {
    if (value === undefined) {
        Reflect.deleteProperty(process.env, name)
        return
    }

    Object.defineProperty(process.env, name, { configurable: true, enumerable: true, value, writable: true })
}

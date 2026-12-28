type RecordFile = { name?: unknown, id?: unknown }

export async function modelCompanions(model: File, records: RecordFile[], load: (id: string, name: string) => Promise<File>) {
    if (!/\.gltf$/i.test(model.name)) return []
    const manifest = JSON.parse(await model.text()) as { buffers?: { uri?: string }[], images?: { uri?: string }[] }
    const names = new Set<string>()
    for (const { uri } of [...(manifest.buffers || []), ...(manifest.images || [])]) {
        if (!uri || /^(?:[a-z][\w+.-]*:|\/)/i.test(uri)) continue
        const name = decodeURIComponent(uri.split(/[?#]/)[0].split('/').pop() || '')
        if (name) names.add(name)
    }
    const files: File[] = []
    for (const name of names) {
        const matches = records.filter(record => record.name === name && typeof record.id === 'string' && record.id)
        if (matches.length !== 1) continue
        const file = await load(String(matches[0].id), name).catch(() => null)
        if (file) files.push(file)
    }
    return files
}

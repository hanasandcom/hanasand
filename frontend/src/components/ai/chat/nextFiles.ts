const manifest = {
    private: true,
    scripts: { build: 'next build', start: 'next start --hostname 0.0.0.0 --port 3000' },
    dependencies: { next: '16.2.4', react: '19.2.5', 'react-dom': '19.2.5' },
}

export function nextFiles(source: string) {
    const files = new Map<string, string>()
    for (const block of source.matchAll(/^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm)) {
        const content = block[2].trim()
        const heading = source.slice(0, block.index).trimEnd().split('\n').pop() || ''
        const label = [content.split('\n')[0], block[1], heading]
            .map(line => line.match(/(?:^|[\s`*])(?:src\/)?((?:app|components|lib|public)\/[\w@/-]+\.(?:[jt]sx?|css|json))(?=$|[\s`*:])/))
            .find(Boolean)
        const page = /^(jsx?|tsx?|javascript|typescript|react)$/i.test(block[1].trim()) && /export default/.test(content)
        const path = label?.[1] || (page ? (/^t/.test(block[1]) ? 'app/page.tsx' : 'app/page.jsx') : '')
        if (!path) continue
        if (files.has(path)) return []
        files.set(path, content)
    }
    const paths = [...files.keys()]
    if (!paths.some(path => /^app\/page\.[jt]sx?$/.test(path))) return []
    if (!paths.some(path => /^app\/layout\.[jt]sx?$/.test(path))) {
        files.set('app/layout.jsx', 'export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}')
    }
    const types = paths.some(path => /\.tsx?$/.test(path))
        ? { typescript: '^5', '@types/react': '^19', '@types/node': '^22', '@types/react-dom': '^19' } : {}
    files.set('package.json', JSON.stringify({ ...manifest, devDependencies: types }))
    files.set('next.config.mjs', 'export default {experimental:{cpus:1},devIndicators:false}')
    return Array.from(files, ([path, content]) => ({ path, content }))
}

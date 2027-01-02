import type { VmProvisionOptions } from './provisionOnHost.ts'

const manifest = {
    private: true,
    scripts: { build: 'next build', start: 'next start --hostname 0.0.0.0 --port 3000' },
    dependencies: { next: '16.2.4', react: '19.2.5', 'react-dom': '19.2.5' },
    devDependencies: {},
}
export const previewStarter = [
    { path: 'package.json', content: JSON.stringify(manifest) },
    { path: 'app/page.jsx', content: 'export default function Page(){return <main>Preparing preview</main>}' },
    { path: 'app/layout.jsx', content: 'export default function Layout({children}){return <html><body>{children}</body></html>}' },
    { path: 'next.config.mjs', content: 'export default {experimental:{cpus:1},devIndicators:false}' },
]

export function previewPayload(name: string, plan: VmProvisionOptions) {
    const files = plan.nextjsProjectFiles
    if (!/^preview-[a-f0-9]{20}$/.test(name) || plan.resources?.cpu !== '1' || plan.resources.memory !== '2GiB'
        || plan.resources.disk !== '20GiB' || plan.services?.length !== 1 || plan.services[0] !== 'nodejs'
        || plan.aptPackages?.length || plan.dnfPackages?.length || !files?.length
        || files.find(f => f.path === 'package.json')?.content !== previewStarter[0].content
        || files.find(f => f.path === 'next.config.mjs')?.content !== previewStarter[3].content) return
    const project = files.filter(f => f.path !== 'package.json' && f.path !== 'next.config.mjs')
    if (!project.some(f => /^app\/page\.jsx?$/.test(f.path)) ||
        project.some(f => !/^(app|components|lib|public)\/(?:[\w-]+\/)*[\w-]+\.(jsx?|css|json)$/.test(f.path))) return
    const data = Buffer.from(JSON.stringify(project)).toString('base64')
    if (data.length <= 96000) return data
}

// The guest has been permanently assigned. Extract and build as its unprivileged owner.
export const installPreview = `printf 'Provisioning\\tBuilding Next.js application\\n' > "$state"
cd "/home/$name/project"
printf '%s' "$3" | base64 -d | runuser -u "$name" -- python3 -c '
import json, pathlib, shutil, sys
shutil.rmtree("app")
shutil.rmtree(".next")
for item in json.load(sys.stdin):
    path = pathlib.Path(item["path"])
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(item["content"])
'
timeout 150 runuser -u "$name" -- /usr/local/bin/npm run build > /var/log/hanasand-nextjs-build.log 2>&1
`

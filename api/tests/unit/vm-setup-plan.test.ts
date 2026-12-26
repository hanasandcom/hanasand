import { expect, mock, test } from 'bun:test'

let completion = '{"summary":"A Node site with a database","services":["nodejs","postgresql"],"packages":["npm","psql","postgresql","ripgrep"],"website":null,"minecraftServerType":null}'
let completionRequests = 0
let completionMessages: Array<{ role: string, content: string }> = []
let completionSequence: string[] = []
mock.module('../../src/utils/auth/tokenWrapper.ts', () => ({ default: async (req: any) => ({ valid: Boolean(req.headers.id), id: req.headers.id }) }))
mock.module('../../src/utils/ai/client.ts', () => ({ requestAiCompletion: async (messages: Array<{ role: string, content: string }>) => { completionRequests += 1; completionMessages = messages; return completionSequence.shift() ?? completion } }))

const { default: Fastify } = await import('fastify')
const { default: postVmSetupPlan } = await import('../../src/handlers/vms/postSetupPlan.ts')
const app = Fastify()
app.post('/vm/setup-plan', postVmSetupPlan)

test('VM setup suggestions require a signed-in user and a bounded prompt', async () => {
    expect((await app.inject({ method: 'POST', url: '/vm/setup-plan', payload: { prompt: 'A small website' } })).statusCode).toBe(401)
    const short = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'no' } })
    const long = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'a'.repeat(1201) } })
    expect(short.statusCode).toBe(400)
    expect(long.statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'blog' } })).statusCode).toBe(200)
})

test('VM setup suggestions accept a fenced plan after unrelated prose braces', async () => {
    const previousCompletion = completion
    try {
        completion = `Example {not a plan}\n\`\`\`json\n${JSON.stringify({ summary: 'Install Node.js', services: ['nodejs'], packages: [], website: null, minecraftServerType: null })}\n\`\`\``
        const result = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install Node.js for me' } })
        expect(result.statusCode).toBe(200)
        expect(result.json().services).toEqual(['nodejs'])
    } finally {
        completion = previousCompletion
    }
})

test('VM setup suggestions retry a malformed model response once', async () => {
    const before = completionRequests
    completionSequence = ['The response was incomplete.', JSON.stringify({ summary: 'A static blog', services: ['website', 'nginx'], packages: [], website: { title: 'Blog', tagline: 'Updates', sections: [] }, minecraftServerType: null })]
    const result = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'blog' } })
    expect(result.statusCode).toBe(200)
    expect(result.json().website.title).toBe('Blog')
    expect(completionRequests - before).toBe(2)
    expect(completionMessages.at(-1)?.content).toContain('one compact, complete JSON object')
})

test('VM setup suggestions separate preset installers from additional packages', async () => {
    const result = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'A small website with a database' } })
    expect(result.statusCode).toBe(200)
    expect(result.json()).toEqual({ summary: 'A Node site with a database', services: ['nodejs', 'postgresql'], packages: ['ripgrep'], website: null, minecraftServerType: null })

    completion = JSON.stringify({ summary: 'Go API with PHP tools and data stores', services: ['go', 'php', 'mysql', 'sqlite'], packages: ['ripgrep', 'golang-go', 'php-cli', 'default-mysql-server', 'sqlite3'], website: null, minecraftServerType: null })
    const commonServices = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'A Go API with PHP tools and data stores' } })
    expect(commonServices.statusCode).toBe(200)
    expect(commonServices.json().services).toEqual(['go', 'php', 'mysql', 'sqlite'])
    expect(commonServices.json().packages).toEqual(['ripgrep'])

    completion = JSON.stringify({ summary: 'A small bakery website', services: ['website', 'nginx'], packages: ['git', 'nginx', 'nodejs'], website: { title: '<script>alert(1)</script>', tagline: 'Fresh bread daily', sections: [{ heading: 'Visit us', body: 'Open every day.' }], gallery: [{ url: 'https://images.example/bread.jpg', alt: 'Freshly baked sourdough', caption: 'Baked this morning' }], contactEmail: 'bakery@example.com' }, minecraftServerType: null })
    const website = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'A bakery website with https://images.example/bread.jpg and bakery@example.com' } })
    expect(website.statusCode).toBe(200)
    expect(website.json().website.title).toBe('<script>alert(1)</script>')
    expect(website.json().website.gallery).toEqual([{ url: 'https://images.example/bread.jpg', alt: 'Freshly baked sourdough', caption: 'Baked this morning' }])
    expect(website.json().website.contactEmail).toBe('bakery@example.com')
    expect(website.json().packages).toEqual(['git'])
    expect(completionMessages[0].content).toContain('For a static website, include website and nginx only')
    expect(completionMessages[0].content).toContain('Contact email creates a mailto link, not a form')

    completion = JSON.stringify({ summary: 'A blog using Next.js', services: ['nodejs', 'nginx'], packages: [], website: { title: 'Blog', tagline: 'Updates', sections: [], gallery: [{ url: 'https://example.com/invented.jpg', alt: 'Invented', caption: '' }], contactEmail: 'contact@example.com' }, minecraftServerType: null })
    const blog = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'blog' } })
    expect(blog.statusCode).toBe(200)
    expect(blog.json().services.sort()).toEqual(['nginx', 'website'])
    expect(blog.json().summary).toBe('A responsive static website based on your description.')
    expect(blog.json().website.gallery).toEqual([])
    expect(blog.json().website.contactEmail).toBe('')

    completion = JSON.stringify({ summary: 'A gallery page', services: ['website', 'nginx'], packages: [], website: { title: 'Gallery', tagline: '', sections: [], gallery: [{ url: 'javascript:alert(1)', alt: 'Unsafe', caption: '' }], contactEmail: '' }, minecraftServerType: null })
    const invalidGallery = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'A photo gallery' } })
    expect(invalidGallery.statusCode).toBe(503)

    completion = JSON.stringify({ summary: 'A modded Java server', services: ['minecraft-java'], website: null, minecraftServerType: 'NEOFORGE' })
    const game = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'A Fabric Minecraft server' } })
    expect(game.statusCode).toBe(200)
    expect(game.json().minecraftServerType).toBe('FABRIC')

    completion = JSON.stringify({ summary: 'A Forge Minecraft server', services: ['minecraft-java'], website: null, minecraftServerType: 'FORGE' })
    const forge = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'A Forge Minecraft server' } })
    expect(forge.statusCode).toBe(200)
    expect(forge.json().minecraftServerType).toBe('FORGE')

    completion = '{"summary":"Run this shell command","services":["unknown"],"website":null,"minecraftServerType":null}'
    const unsupported = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Something custom' } })
    expect(unsupported.statusCode).toBe(503)
    expect(unsupported.json()).toEqual({ error: 'Could not generate a setup. Try again with the software names or exact package names.' })

    completion = JSON.stringify({ summary: 'Run shell command', services: [], packages: ['; rm -rf /'], website: null, minecraftServerType: null })
    const unsafePackage = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Something custom' } })
    expect(unsafePackage.statusCode).toBe(503)
})

test('NixOS setup plans accept the NixOS image and nixpkgs attributes', async () => {
    const old = completion
    try {
        completion = JSON.stringify({ summary: 'Install Nginx and ripgrep', services: ['nginx'], packages: ['ripgrep'], website: null, minecraftServerType: null })
        const result = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install Nginx and ripgrep', os: 'nixos-26.05' } })
        expect(result.statusCode).toBe(200)
        expect(result.json().services).toEqual(['nginx'])
        expect(result.json().packages).toEqual(['ripgrep'])
        expect(completionMessages[0].content).toContain('pinned nixpkgs')
    } finally {
        completion = old
    }
})

test('unsupported game requests cannot be remapped to Minecraft Java', async () => {
    const callsBefore = completionRequests
    const bedrock = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Set up a Minecraft Bedrock server' } })
    expect(bedrock.statusCode).toBe(422)
    expect(bedrock.json()).toEqual({ error: 'Minecraft Bedrock is not available yet. This VM builder currently supports Minecraft Java Edition.' })
    expect(completionRequests).toBe(callsBefore)

    completion = JSON.stringify({ summary: 'This game is not supported.', unsupportedReason: 'This game server is not available yet.', services: [], packages: [], website: null, minecraftServerType: null })
    const unsupportedGame = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Set up an ARK Survival Ascended server' } })
    expect(unsupportedGame.statusCode).toBe(422)
    expect(unsupportedGame.json()).toEqual({ error: 'This game server is not available yet.' })
})

test('short game prompts select their exact supported server without model guesses', async () => {
    const prompts = [
        ['cs server', 'game-cs2'],
        ['terraria server', 'game-terraria'],
        ['factorio server', 'game-factorio'],
        ['valheim server', 'game-valheim'],
        ['luanti server', 'game-luanti'],
        ['openra server', 'game-openra'],
        ['xonotic server', 'game-xonotic'],
        ['teeworlds server', 'game-teeworlds'],
        ['warfork server', 'game-warfork'],
        ['wolfenstein enemy territory server', 'game-wolfet'],
    ] as const
    const callsBefore = completionRequests
    for (const [prompt, service] of prompts) {
        const result = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt } })
        expect(result.statusCode).toBe(200)
        expect(result.json()).toMatchObject({ services: [service], packages: [], website: null, minecraftServerType: null })
    }
    expect(completionRequests).toBe(callsBefore)
    const incompatibleOs = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'terraria server', os: 'kali' } })
    expect(incompatibleOs.statusCode).toBe(422)
    const twoGames = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'cs2 and terraria servers' } })
    expect(twoGames.statusCode).toBe(422)
})

test('Rocky Linux setup plans use DNF services and additional repository packages', async () => {
    completion = JSON.stringify({ summary: 'Node and PostgreSQL on Rocky', services: ['nodejs', 'postgresql'], packages: [], website: null, minecraftServerType: null })
    const supported = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install Node and PostgreSQL', os: 'rocky-9' } })
    expect(supported.statusCode).toBe(200)
    expect(supported.json().services).toEqual(['nodejs', 'postgresql'])
    expect(completionMessages[0].content).toContain('Enterprise Linux distribution uses DNF')

    completion = JSON.stringify({ summary: 'Custom package', services: [], packages: ['ripgrep'], website: null, minecraftServerType: null })
    const customPackage = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install ripgrep', os: 'rocky-9' } })
    expect(customPackage.json().packages).toEqual(['ripgrep'])
})

test('CentOS Stream setup plans use DNF services and additional repository packages', async () => {
    completion = JSON.stringify({ summary: 'Node and PostgreSQL on CentOS Stream', services: ['nodejs', 'postgresql'], packages: [], website: null, minecraftServerType: null })
    const supported = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install Node and PostgreSQL', os: 'centos-stream-10' } })
    expect(supported.statusCode).toBe(200)
    expect(supported.json().services).toEqual(['nodejs', 'postgresql'])
    expect(completionMessages[0].content).toContain('Enterprise Linux distribution uses DNF')

    completion = JSON.stringify({ summary: 'Custom package', services: [], packages: ['ripgrep'], website: null, minecraftServerType: null })
    const customPackage = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install ripgrep', os: 'centos-stream-10' } })
    expect(customPackage.json().packages).toEqual(['ripgrep'])
})

test('AlmaLinux setup plans use DNF services and additional repository packages', async () => {
    completion = JSON.stringify({ summary: 'Node and PostgreSQL on AlmaLinux', services: ['nodejs', 'postgresql'], packages: [], website: null, minecraftServerType: null })
    const supported = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install Node and PostgreSQL', os: 'almalinux-9' } })
    expect(supported.statusCode).toBe(200)
    expect(supported.json().services).toEqual(['nodejs', 'postgresql'])
    expect(completionMessages[0].content).toContain('Enterprise Linux distribution uses DNF')

    completion = JSON.stringify({ summary: 'Custom package', services: [], packages: ['ripgrep'], website: null, minecraftServerType: null })
    const customPackage = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install ripgrep', os: 'almalinux-9' } })
    expect(customPackage.json().packages).toEqual(['ripgrep'])
})

test('Kali setup plans use packages from the Kali rolling archive', async () => {
    const response = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install Docker', os: 'kali' } })
    expect(response.statusCode).toBe(200)
    expect(completionMessages[0].content).toContain('Kali rolling archive')
})

test('Fedora Server setup plans use DNF services and additional repository packages', async () => {
    completion = JSON.stringify({ summary: 'Node and PostgreSQL on Fedora', services: ['nodejs', 'postgresql'], packages: [], website: null, minecraftServerType: null })
    const supported = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install Node and PostgreSQL', os: 'fedora-44' } })
    expect(supported.statusCode).toBe(200)
    expect(supported.json().services).toEqual(['nodejs', 'postgresql'])
    expect(completionMessages[0].content).toContain('Enterprise Linux distribution uses DNF')

    completion = JSON.stringify({ summary: 'Custom package', services: [], packages: ['ripgrep'], website: null, minecraftServerType: null })
    const customPackage = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install ripgrep', os: 'fedora-44' } })
    expect(customPackage.json().packages).toEqual(['ripgrep'])

    completion = JSON.stringify({ summary: 'Nginx website on Fedora', services: ['nginx', 'website'], packages: [], website: { title: 'Test', tagline: '', sections: [], gallery: [], contactEmail: '' }, minecraftServerType: null })
    const nginx = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Create a hello world nginx website', os: 'fedora-44' } })
    expect(nginx.statusCode).toBe(200)
    expect(nginx.json().services).toEqual(['nginx', 'website'])
})

test('custom web app requests return validated source and a server-owned runtime manifest', async () => {
    completion = JSON.stringify({
        summary: 'A private task board that saves items in this browser.',
        services: [],
        packages: [],
        website: null,
        minecraftServerType: null,
        projectFiles: [
            { path: 'src/app/page.jsx', content: 'export default function Page(){return <main>Task board</main>}' },
            { path: 'src/app/layout.jsx', content: 'export default function Layout({children}){return <html><body>{children}</body></html>}' },
            { path: 'src/app/globals.css', content: 'body { font-family: sans-serif; }' },
        ],
    })
    const result = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Build an interactive task board' } })
    expect(result.statusCode).toBe(200)
    expect(result.json().services).toEqual(['nodejs'])
    expect(result.json().projectFiles).toHaveLength(4)
    const packageJson = JSON.parse(result.json().projectFiles.find((file: { path: string }) => file.path === 'package.json').content)
    expect(packageJson.dependencies).toEqual({ next: '16.2.4', react: '19.2.5', 'react-dom': '19.2.5' })
    expect(packageJson.scripts).toEqual({ build: 'next build', start: 'next start --hostname 0.0.0.0 --port 3000' })
    expect(completionMessages[0].content).toContain('Do not return package.json; the server adds a fixed manifest')

    completion = JSON.stringify({
        summary: 'Unsafe app', services: ['nodejs'], packages: [], website: null, minecraftServerType: null,
        projectFiles: [
            { path: 'src/app/page.jsx', content: 'export default function Page(){return null}' },
            { path: 'src/app/layout.jsx', content: 'export default function Layout({children}){return <html><body>{children}</body></html>}' },
            { path: 'next.config.js', content: 'require("child_process").execSync("id")' },
        ],
    })
    const rejected = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Build an interactive task board' } })
    expect(rejected.statusCode).toBe(503)
})

test('an empty AI plan cannot be used to create a blank VM silently', async () => {
    completion = JSON.stringify({ summary: 'This custom request is not supported yet.', services: [], packages: [], website: null, minecraftServerType: null })
    const emptyPlan = await app.inject({ method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Install a custom app' } })
    expect(emptyPlan.statusCode).toBe(422)
    expect(emptyPlan.json()).toEqual({ error: 'This custom request is not supported yet.' })
})

test('Ubuntu desktop requests install both Codex clients, skip unavailable Hanasand and generate a name', async () => {
    const before = completion
    try {
        completion = '`workbench`'
        const prompt = 'ubuntu desktop with codex and hanasand desktop installed.'
        const result = await app.inject({
            method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt, os: 'ubuntu-24.04', suggestName: true },
        })
        expect(result.json()).toMatchObject({
            os: 'ubuntu-24.04-desktop', services: ['codex-cli', 'codex-desktop'], skippedHanasand: true, suggestedName: 'workbench',
        })
        expect(completionMessages.at(-1)?.content).toBe(prompt)
        const plain = await app.inject({
            method: 'POST', url: '/vm/setup-plan', headers: { id: 'user' }, payload: { prompt: 'Ubuntu Desktop' },
        })
        expect(plain.json().services).toEqual([])
    } finally { completion = before }
})

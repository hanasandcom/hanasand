type Scene = {
    label: string
    prompt: string
    command: string
    columns?: string[]
    rows: string[][]
    answer: string
}

export const scenes: Scene[] = [
    {
        label: 'VMs', prompt: 'List my VMs and their hosts.',
        command: 'list_my_vms()', columns: ['VM', 'Host', 'State'],
        rows: [['web-01', 'oslo-01', 'Running'], ['worker-02', 'oslo-02', 'Running'], ['staging', 'oslo-01', 'Stopped']],
        answer: 'Two VMs are running. Staging is stopped.',
    },
    {
        label: 'Hosts', prompt: 'Which host is busiest?',
        command: 'list_hosts()', columns: ['Host', 'VMs', 'CPU'],
        rows: [['oslo-02', '1', '68%'], ['oslo-01', '2', '24%'], ['bergen-01', '0', '4%']],
        answer: 'oslo-02 leads at 68% CPU. It runs worker-02.',
    },
    {
        label: 'Subagents', prompt: 'Use two agents to check worker-02.',
        command: 'Spawn 2 subagents', columns: ['Agent', 'Task', 'Result'],
        rows: [['Agent 1', 'Read logs', 'Build started'], ['Agent 2', 'Check CPU', '68% in use']],
        answer: 'The CPU spike started when the build began.',
    },
    {
        label: 'Bakery', prompt: 'Build a Next.js bakery site and run it on web-01.',
        command: 'ssh web-01',
        rows: [
            ['npx create-next-app@latest bakery --yes', 'Next.js project created'],
            ['Write bakery/app/page.tsx', 'Added a pastry menu and pickup hours'],
            ['cd bakery && npm run build', 'Production build ready'],
            ['pm2 start npm --name bakery -- start', 'Service online on port 3000'],
            ['curl -I localhost:3000', 'HTTP 200 OK'],
        ],
        answer: 'The bakery is running on web-01:3000.',
    },
    {
        label: 'Tests', prompt: 'Test the bakery pickup form before opening orders.',
        command: 'web-01 ~/bakery',
        rows: [
            ['npx playwright test pickup.spec.ts', '3 tests started'],
            ['Select a pastry and pickup time', 'Passed'],
            ['Reject a time outside opening hours', 'Passed'],
            ['Confirm the order total', 'Passed'],
        ],
        answer: 'All three pickup tests passed.',
    },
    {
        label: 'Logs', prompt: 'Why are customers seeing a 404 on the bakery site?',
        command: 'web-01 ~/bakery',
        rows: [
            ['pm2 logs bakery --lines 50 --nostream', 'GET /pastries 404'],
            ['grep -n pastries app/page.tsx', 'Menu link points to /pastries'],
            ['Check the menu section in app/page.tsx', 'Found the anchor #menu'],
        ],
        answer: 'The menu is on the homepage. Change the link to /#menu.',
    },
]

function timeline(scene: Scene) {
    const frames: Array<{ prompt: string; command: string; rows: number; done: number; answer: string; delay: number; line?: string }> = []
    const agents = scene.label === 'Subagents'
    for (let i = 0; i <= scene.prompt.length; i++) {
        frames.push({ prompt: scene.prompt.slice(0, i), command: '', rows: 0, done: 0, answer: '', delay: i === scene.prompt.length ? 350 : 42 })
    }
    const { prompt, command, rows, answer } = scene
    for (let i = 1; i <= command.length; i++) {
        frames.push({ prompt, command: command.slice(0, i), rows: 0, done: 0, answer: '', delay: i === command.length ? 650 : 48 })
    }
    for (let i = 1; i <= rows.length; i++) {
        if (!scene.columns) {
            const [line] = rows[i - 1]
            for (let n = 1; n <= line.length; n += 2) {
                frames.push({ prompt, command, rows: i, done: i - 1, answer: '', line: line.slice(0, n), delay: 30 })
            }
            frames.push({ prompt, command, rows: i, done: i - 1, answer: '', line, delay: 500 })
            frames.push({ prompt, command, rows: i, done: i, answer: '', delay: 600 })
            continue
        }
        frames.push({ prompt, command, rows: i, done: agents ? 0 : i, answer: '', delay: agents ? (i === rows.length ? 1600 : 400) : 240 })
    }
    if (agents) {
        for (let i = 1; i <= rows.length; i++) {
            frames.push({ prompt, command, rows: rows.length, done: i, answer: '', delay: 650 })
        }
    }
    for (let i = 1; i <= answer.length; i++) {
        frames.push({ prompt, command, rows: rows.length, done: rows.length, answer: answer.slice(0, i), delay: i === answer.length ? 3200 : 24 })
    }
    if (scene.label === 'Bakery') {
        frames[frames.length - 1].delay = 8300
    }
    let end = 0
    return frames.map(frame => {
        end += frame.delay
        // The service is online before the final HTTP check runs.
        const preview = scene.label === 'Bakery' && frame.done >= rows.length - 1
        return { ...frame, end, preview }
    })
}

export const sequences = scenes.map(timeline)
export const durations = sequences.map(frames => frames[frames.length - 1].end)

export const goals = [
    {
        id: 'build', title: 'Build a web app', action: 'Create a preview', href: '/applications?new=1',
        prompt: 'Help me build my first web app. Ask what it should do and who will use it. Then propose the smallest working version.',
    },
    {
        id: 'deploy', title: 'Deploy a repository', action: 'Choose a repository', href: '/applications?new=1',
        prompt: 'Help me deploy my repository. Ask which repo to use, check its build and start commands, then plan a staging preview.',
    },
    {
        id: 'monitor', title: 'Monitor a website', action: 'Create a service check', href: '/automation/health?setup=web',
        prompt: 'Ask which site I own and what a healthy response looks like. Help me configure a service check and an alert.',
    },
] as const

export const templates = [
    ['Bakery storefront', 'Create a responsive bakery menu with a cart, quantity controls and pickup times. Use sample products.'],
    ['Team dashboard', 'Build a team dashboard with a task list, owner filters and a weekly progress chart using fictional data.'],
    ['Status page', 'Build an accessible service status page with uptime, incident history and a maintenance banner using sample events.'],
] as const

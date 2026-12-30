import { Bot, Building2, Boxes, Briefcase, Layers, Rocket, CodeXml, Gauge, Globe, Radar, ScrollText, ShieldCheck, Users, Wrench } from 'lucide-react'
import type { Package } from './estimate'
import { bundles } from './estimate'

export const products = [
    ['seats', Users, 'Workspace seats', 'first seat free'],
    ['ai', Bot, 'Hanasand AI', 'million tokens / month'],
    ['compute', Boxes, 'VMs & containers', '1 GiB instances · first 3 free'],
    ['logs', ScrollText, 'Logs', 'GB / month'],
    ['browser', Globe, 'Sandbox', 'runs / month'],
    ['checks', Gauge, 'Load testing', 'checks / month'],
    ['intel', Radar, 'Threat intelligence', 'searches / day'],
    ['monitoring', ShieldCheck, 'Monitoring', 'watch terms'],
    ['scanner', Wrench, 'Security Scanner', 'targets'],
] as const

export const productLinks: Record<keyof Package, string> = {
    seats: '/s', ai: '/download', compute: '/vms', logs: '/logs/search',
    browser: '/sandbox', checks: '/test', intel: '/ti', monitoring: '/findings', scanner: '/solutions/scanner',
}

const icons = { Starter: Boxes, Developers: CodeXml, Team: Users, Studio: Layers, Operations: ScrollText, Business: Briefcase, Scale: Rocket, Enterprise: Building2 }
export const presets = bundles.map(([name, , limits]) => [name, icons[name], limits] as const)

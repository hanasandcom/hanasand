export const vmOperatingSystems = [
    { id: 'ubuntu-24.04', label: 'Ubuntu 24.04 LTS', description: 'Stable choice for most projects' },
    { id: 'ubuntu-24.04-desktop', label: 'Ubuntu 24.04 Desktop', description: 'Graphical desktop · 8 GB RAM and 40 GB disk' },
    { id: 'puredarwin', label: 'PureDarwin Desktop', description: 'Argon desktop in your browser · 4 GB RAM · 1 vCPU' },
    { id: 'ubuntu-26.04', label: 'Ubuntu 26.04 LTS', description: 'Latest long-term support release' },
    { id: 'ubuntu-22.04', label: 'Ubuntu 22.04 LTS', description: 'For older software requirements' },
    { id: 'debian-13', label: 'Debian 13', description: 'Stable server release with a minimal base system' },
    { id: 'kali', label: 'Kali Linux 2026.3', description: 'Isolated security testing VM · 30 GB disk minimum' },
    { id: 'fedora-44', label: 'Fedora Server 44', description: 'Current community Linux server release from the Red Hat ecosystem' },
    { id: 'almalinux-9', label: 'AlmaLinux 9', description: 'Enterprise Linux compatible server release' },
    { id: 'rocky-9', label: 'Rocky Linux 9', description: 'Enterprise Linux compatible server release' },
    { id: 'centos-stream-10', label: 'CentOS Stream 10', description: 'Current CentOS Stream release for Enterprise Linux workloads' },
    { id: 'nixos-26.05', label: 'NixOS 26.05', description: 'Declarative Linux system with reproducible package and service setup' },
] as const

export const vmResourceOptions = [
    { id: 'small', label: 'Small · 1 vCPU · 2 GB · 10 GB disk', cpu: '1', memory: '2GiB', disk: '10GiB' },
    { id: 'standard', label: 'Standard · 2 vCPU · 4 GB · 20 GB disk', cpu: '2', memory: '4GiB', disk: '20GiB' },
    { id: 'large', label: 'Large · 4 vCPU · 8 GB · 40 GB disk', cpu: '4', memory: '8GiB', disk: '40GiB' },
    { id: 'custom', label: 'Custom allocation', cpu: '2', memory: '4GiB', disk: '40GiB' },
] as const

export const vmGameServers = [
    { id: 'game-cs2', label: 'Counter-Strike 2', description: 'Dedicated CS2 server · Steam token needed for public listing', minMemoryGiB: 8, minDiskGiB: 100, ports: [{ port: 27015, protocol: 'udp' }, { port: 27015, protocol: 'tcp' }] },
    { id: 'game-terraria', label: 'Terraria', description: 'Dedicated Terraria world using the official server download', minMemoryGiB: 2, minDiskGiB: 20, ports: [{ port: 7777, protocol: 'tcp' }] },
    { id: 'game-factorio', label: 'Factorio', description: 'Persistent multiplayer factory', minMemoryGiB: 4, minDiskGiB: 20, ports: [{ port: 34197, protocol: 'udp' }] },
    { id: 'game-valheim', label: 'Valheim', description: 'Dedicated survival world', minMemoryGiB: 4, minDiskGiB: 30, ports: [{ port: 2456, protocol: 'udp' }, { port: 2457, protocol: 'udp' }] },
    { id: 'game-luanti', label: 'Luanti', description: 'Open source voxel world', minMemoryGiB: 2, minDiskGiB: 20, ports: [{ port: 30000, protocol: 'udp' }] },
    { id: 'game-openra', label: 'OpenRA: Red Alert', description: 'Real-time strategy matches', minMemoryGiB: 2, minDiskGiB: 20, ports: [{ port: 1234, protocol: 'tcp' }] },
    { id: 'game-xonotic', label: 'Xonotic', description: 'Fast arena shooter', minMemoryGiB: 2, minDiskGiB: 20, ports: [{ port: 26000, protocol: 'udp' }] },
    { id: 'game-teeworlds', label: 'Teeworlds', description: 'Multiplayer 2D action', minMemoryGiB: 2, minDiskGiB: 20, ports: [{ port: 8303, protocol: 'udp' }] },
    { id: 'game-warfork', label: 'Warfork', description: 'Arena shooter server', minMemoryGiB: 2, minDiskGiB: 20, ports: [{ port: 44400, protocol: 'udp' }] },
    { id: 'game-wolfet', label: 'Wolfenstein: Enemy Territory', description: 'Team-based shooter server', minMemoryGiB: 2, minDiskGiB: 20, ports: [{ port: 27960, protocol: 'udp' }] },
] as const

export type VmGameServer = typeof vmGameServers[number]
export function isVmGameServer(id: string) {
    return id === 'minecraft-java' || vmGameServers.some(game => game.id === id)
}

export const vmServices = [
    { id: 'nodejs', group: 'Development', label: 'Node.js + npm', description: 'Node.js 24 LTS and npm' },
    { id: 'bun', group: 'Development', label: 'Bun', description: 'JavaScript runtime and package manager' },
    { id: 'python', group: 'Development', label: 'Python', description: 'Python 3 and pip' },
    { id: 'java', group: 'Development', label: 'Java', description: 'Java runtime and compiler for the selected operating system' },
    { id: 'go', group: 'Development', label: 'Go', description: 'Go compiler and standard toolchain' },
    { id: 'php', group: 'Development', label: 'PHP + Composer', description: 'PHP CLI and Composer package manager' },
    { id: 'rust', group: 'Development', label: 'Rust', description: 'Rust compiler and Cargo package manager' },
    { id: 'ruby', group: 'Development', label: 'Ruby', description: 'Ruby, RubyGems and native extension headers' },
    { id: 'cpp', group: 'Development', label: 'C / C++', description: 'GCC compiler and standard build tools' },
    { id: 'docker', group: 'Development', label: 'Docker', description: 'Docker Engine and Compose' },
    { id: 'postgresql', group: 'Data', label: 'PostgreSQL', description: 'PostgreSQL database server' },
    { id: 'mysql', group: 'Data', label: 'MySQL / MariaDB', description: 'Relational database using MySQL or MariaDB, depending on the operating system' },
    { id: 'redis', group: 'Data', label: 'Redis', description: 'Redis in-memory data store' },
    { id: 'sqlite', group: 'Data', label: 'SQLite', description: 'Lightweight embedded database and command-line tools' },
    { id: 'nginx', group: 'Web', label: 'Nginx', description: 'Web server for sites and apps' },
    { id: 'website', group: 'Web', label: 'Website', description: 'A responsive site generated from your description or a ready-to-edit starter' },
    { id: 'minecraft-java', group: 'Game servers', label: 'Minecraft Java', description: 'Vanilla or modded server with Paper, Fabric, Quilt, Forge, NeoForge, Purpur or Folia' },
    ...vmGameServers.map(game => ({ id: game.id, group: 'Game servers' as const, label: game.label, description: game.description })),
] as const

const nixosServiceIds = new Set([
    'nodejs', 'postgresql', 'mysql', 'sqlite', 'redis', 'python', 'bun', 'rust', 'ruby', 'cpp',
    'docker', 'java', 'go', 'php', 'nginx', 'website',
])

export function isVmServiceAvailableOnOs(service: string, os: string) {
    if (os === 'puredarwin') return false
    if (service === 'codex-cli') return os.startsWith('ubuntu-')
    if (service === 'codex-desktop') return os === 'ubuntu-24.04-desktop'
    if (service === 'minecraft-java') return os !== 'nixos-26.05'
    if (service.startsWith('game-')) return os === 'ubuntu-24.04'
    if (os === 'nixos-26.05') return nixosServiceIds.has(service)
    return true
}

export const vmServiceTabs = [
    { id: 'development', label: 'Development', groups: ['Development'] },
    { id: 'data', label: 'Data', groups: ['Data'] },
    { id: 'web-games', label: 'Web & games', groups: ['Web', 'Game servers'] },
] as const
export const vmMinecraftServerTypes = [
    { id: 'PAPER', label: 'Paper', description: 'Fast server with plugin support' },
    { id: 'VANILLA', label: 'Vanilla', description: 'The official unmodified server' },
    { id: 'FABRIC', label: 'Fabric', description: 'Lightweight mod support' },
    { id: 'QUILT', label: 'Quilt', description: 'Community mod loader compatible with many Fabric mods' },
    { id: 'NEOFORGE', label: 'NeoForge', description: 'Modded servers for modern Minecraft versions' },
    { id: 'FORGE', label: 'Forge', description: 'A widely used mod loader with a large mod library' },
    { id: 'PURPUR', label: 'Purpur', description: 'Paper-compatible server with more configuration options' },
    { id: 'FOLIA', label: 'Folia', description: 'Region-threaded Paper server for larger worlds' },
] as const

export type VmMinecraftServerType = typeof vmMinecraftServerTypes[number]['id']

export const vmMinecraftAddons = {
    PAPER: [
        { id: 'essentialsx', label: 'EssentialsX', description: 'Homes, warps and useful server commands' },
        { id: 'luckperms', label: 'LuckPerms', description: 'Groups and permissions' },
        { id: 'viaversion', label: 'ViaVersion', description: 'Let newer Minecraft clients join' },
        { id: 'viabackwards', label: 'ViaBackwards', description: 'Let older clients join · installs ViaVersion too' },
        { id: 'worldedit', label: 'WorldEdit', description: 'Build and edit large areas' },
        { id: 'placeholderapi', label: 'PlaceholderAPI', description: 'Shared placeholders for compatible plugins' },
        { id: 'chunky', label: 'Chunky', description: 'Pre-generate the world to reduce exploration lag' },
    ],
    FOLIA: [
        { id: 'viaversion', label: 'ViaVersion', description: 'Let newer Minecraft clients join' },
        { id: 'viabackwards', label: 'ViaBackwards', description: 'Let older clients join · installs ViaVersion too' },
        { id: 'placeholderapi', label: 'PlaceholderAPI', description: 'Shared placeholders for compatible plugins' },
        { id: 'chunky', label: 'Chunky', description: 'Pre-generate the world to reduce exploration lag' },
    ],
    FABRIC: [
        { id: 'fabric-api', label: 'Fabric API', description: 'Common library required by many Fabric mods' },
        { id: 'lithium', label: 'Lithium', description: 'Server-side performance improvements' },
        { id: 'ferritecore', label: 'FerriteCore', description: 'Reduce server memory use' },
        { id: 'krypton', label: 'Krypton', description: 'Optimize Minecraft networking' },
        { id: 'carpet', label: 'Carpet', description: 'Technical gameplay rules and server tools' },
        { id: 'chunky', label: 'Chunky', description: 'Pre-generate the world to reduce exploration lag' },
        { id: 'spark', label: 'spark', description: 'Server performance profiler' },
    ],
    QUILT: [
        { id: 'qsl', label: 'Quilt Standard Libraries', description: 'Quilt libraries and Fabric API compatibility' },
        { id: 'lithium', label: 'Lithium', description: 'Server-side performance improvements' },
        { id: 'ferritecore', label: 'FerriteCore', description: 'Reduce server memory use' },
        { id: 'spark', label: 'spark', description: 'Server performance profiler' },
    ],
    FORGE: [
        { id: 'jei', label: 'Just Enough Items', description: 'Browse recipes and items' },
        { id: 'ferritecore', label: 'FerriteCore', description: 'Reduce server memory use' },
        { id: 'modernfix', label: 'ModernFix', description: 'Performance and memory optimizations' },
        { id: 'chunky', label: 'Chunky', description: 'Pre-generate the world to reduce exploration lag' },
        { id: 'spark', label: 'spark', description: 'Server performance profiler' },
    ],
    NEOFORGE: [
        { id: 'jei', label: 'Just Enough Items', description: 'Browse recipes and items' },
        { id: 'ferritecore', label: 'FerriteCore', description: 'Reduce server memory use' },
        { id: 'modernfix', label: 'ModernFix', description: 'Performance and memory optimizations' },
        { id: 'chunky', label: 'Chunky', description: 'Pre-generate the world to reduce exploration lag' },
        { id: 'spark', label: 'spark', description: 'Server performance profiler' },
    ],
} as const

export type VmOperatingSystem = typeof vmOperatingSystems[number]['id']
export type VmService = typeof vmServices[number]['id']

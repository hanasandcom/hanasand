export const targets = ['darwin', 'linux', 'windows'].flatMap(os =>
    ['arm64', 'amd64'].map(arch => 'hanasand-' + os + '-' + arch + (os === 'windows' ? '.exe' : '')))
export const roots = ['install.sh', 'install.ps1', 'hanasand-cli.tar.gz']
export const files = ['latest.json', ...roots, ...targets]
export const chunkSize = 768 * 1024
export const versionPattern = /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/
export type Release = {
    version: string
    assets: Record<string, { size: number, sha256: string }>
    history: [string, string][]
}

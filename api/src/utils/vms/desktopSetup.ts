export const desktopImage = 'ubuntu-24.04-desktop'
export const promptApps = ['codex-cli', 'codex-desktop'] as const

export function compatibleApps(os: unknown, services: readonly string[]) {
    if (services.includes('codex-cli') && !String(os ?? 'ubuntu-24.04').startsWith('ubuntu-')) return false
    return os === desktopImage || !services.some(id => id === 'codex-desktop')
}

export function appInstallScript(services: string[]) {
    const steps = []
    if (services.includes('codex-cli')) steps.push(`set_stage 'Installing Codex CLI'
npm install --prefix /usr/local --global --ignore-scripts --no-audit --no-fund @openai/codex@0.180.0
codex --version`)
    if (services.includes('codex-desktop')) steps.push(`set_stage 'Installing ChatGPT with Codex'
repo=https://persistent.oaistatic.com/codex-app-prod/linux/deb/pool/main/c/chatgpt
curl -fsS --retry 3 --max-time 600 "$repo"/chatgpt_26.1218.51550_amd64.deb -o "$app_dir/chatgpt.deb"
echo "cb236399f84e7c71f5507bf3c5f1bebed5e1d23e69c941ffd336899a00444201  $app_dir/chatgpt.deb" | sha256sum -c -
apt-get -y install "$app_dir/chatgpt.deb"`)
    if (!services.includes('codex-desktop')) return steps.join('\n')
    return `app_dir=$(mktemp -d)
${steps.join('\n')}
rm -f "$app_dir/chatgpt.deb"
rmdir "$app_dir"`
}

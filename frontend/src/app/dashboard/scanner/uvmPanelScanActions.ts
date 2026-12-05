import type { NmapScanProfile, UvmAsset, UvmDashboard, UvmRun } from '@/utils/monitoring/types'

export function createUvmPanelScanActions(input: {
    servicesPaused: boolean
    assetNmapProfiles: Record<string, NmapScanProfile>
    tenableScanIds: Record<string, string>
    defaultTenableScanId?: string
    setBusy: (value: string) => void
    setMessage: (value: string) => void
    refresh: () => Promise<UvmDashboard>
    runNmap: (assetId: string, profile: NmapScanProfile) => Promise<{ run: UvmRun }>
    runNaabu: (assetId: string) => Promise<{ run: UvmRun }>
    runMasscan: (assetId: string) => Promise<{ run: UvmRun }>
    runAngryIp: (assetId: string) => Promise<{ run: UvmRun }>
    runTenable: (assetId: string, scanId: string) => Promise<{ run: UvmRun }>
    runGvm: (assetId: string) => Promise<{ run: UvmRun }>
    runZap: (assetId: string) => Promise<{ run: UvmRun }>
    runTestssl: (assetId: string) => Promise<{ run: UvmRun }>
    runNuclei: (assetId: string) => Promise<{ run: UvmRun }>
    runNikto: (assetId: string) => Promise<{ run: UvmRun }>
    runSslyze: (assetId: string) => Promise<{ run: UvmRun }>
    runWapiti: (assetId: string) => Promise<{ run: UvmRun }>
    runWhatweb: (assetId: string) => Promise<{ run: UvmRun }>
    runHttpx: (assetId: string) => Promise<{ run: UvmRun }>
    runTlsx: (assetId: string) => Promise<{ run: UvmRun }>
    runKatana: (assetId: string) => Promise<{ run: UvmRun }>
    runWafw00f: (assetId: string) => Promise<{ run: UvmRun }>
}) {
    async function run(asset: UvmAsset, engine: string, queuedMessage: string, action: () => Promise<unknown>) {
        input.setBusy(`${asset.id}${engine ? `:${engine}` : ''}`)
        input.setMessage('')
        try {
            await action()
            await input.refresh()
            input.setMessage(`${queuedMessage} scan queued for ${asset.hostname}.`)
        } catch (error) {
            input.setMessage(error instanceof Error ? error.message : `${queuedMessage} scan could not start.`)
        } finally {
            input.setBusy('')
        }
    }

    return {
        scan: (asset: UvmAsset) => run(asset, '', 'Nmap', () => input.runNmap(
            asset.id, input.assetNmapProfiles[asset.id] || 'tcp-top-1000',
        )),
        scanWithNaabu: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'naabu', 'Naabu', () => input.runNaabu(asset.id)),
        scanWithMasscan: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'masscan', 'Masscan', () => input.runMasscan(asset.id)),
        scanWithAngryIp: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'angry-ip-scanner', 'Angry IP reachability', () => input.runAngryIp(asset.id)),
        scanWithTenable: (asset: UvmAsset) => {
            const scanId = input.tenableScanIds[asset.id] || input.defaultTenableScanId
            return scanId ? run(asset, 'tenable', 'Tenable', () => input.runTenable(asset.id, scanId)) : Promise.resolve()
        },
        scanWithGvm: (asset: UvmAsset) => run(asset, 'gvm', 'Greenbone', () => input.runGvm(asset.id)),
        scanWithZap: (asset: UvmAsset) => run(asset, 'zap', 'ZAP', () => input.runZap(asset.id)),
        scanWithTestssl: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'testssl', 'TestSSL TLS configuration', () => input.runTestssl(asset.id)),
        scanWithNuclei: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'nuclei', 'Nuclei safe HTTP checks', () => input.runNuclei(asset.id)),
        scanWithNikto: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'nikto', 'Nikto safe web checks', () => input.runNikto(asset.id)),
        scanWithSslyze: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'sslyze', 'SSLyze TLS checks', () => input.runSslyze(asset.id)),
        scanWithWapiti: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'wapiti', 'Wapiti passive web checks', () => input.runWapiti(asset.id)),
        scanWithWhatweb: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'whatweb', 'WhatWeb technology fingerprint', () => input.runWhatweb(asset.id)),
        scanWithHttpx: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'httpx', 'HTTPX root probe', () => input.runHttpx(asset.id)),
        scanWithTlsx: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'tlsx', 'tlsx certificate metadata', () => input.runTlsx(asset.id)),
        scanWithKatana: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'katana', 'Katana same-origin crawl', () => input.runKatana(asset.id)),
        scanWithWafw00f: (asset: UvmAsset) => input.servicesPaused ? Promise.resolve()
            : run(asset, 'wafw00f', 'WAFW00F origin detection', () => input.runWafw00f(asset.id)),
    }
}

import { spawn } from 'node:child_process'

export async function launchChromium(chromium, cliPath, launchOptions = {}, options = {}) {
    try {
        return await chromium.launch(launchOptions)
    } catch (error) {
        if (!/Executable doesn't exist at /.test(error instanceof Error ? error.message : String(error))) throw error
    }

    const install = options.install || installChromium
    const result = await install(cliPath)
    if (result.code !== 0) {
        const detail = result.error || result.stderr || result.stdout || `exit code ${result.code}`
        throw new Error(`Playwright Chromium was missing and installation failed: ${String(detail).trim().slice(-1200)}`)
    }
    return chromium.launch(launchOptions)
}

function installChromium(cliPath) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [cliPath, 'install', 'chromium'], { stdio: 'inherit' })
        child.once('error', reject)
        child.once('close', code => resolve({ code: code ?? 1 }))
    })
}

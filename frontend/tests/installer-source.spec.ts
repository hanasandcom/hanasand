import { expect, test } from '@playwright/test'

for (const platform of ['macos', 'windows', 'linux']) {
    test(`installer source opens as text on ${platform}`, async ({ page }) => {
        const path = platform === 'windows' ? '/install.ps1' : '/install.sh'
        const downloads: string[] = []
        page.on('download', download => downloads.push(download.url()))
        await page.goto('/download?platform=' + platform)
        const original = page.url()
        const source = page.waitForResponse(response => new URL(response.url()).pathname === path)
        await page.getByText('View installer source').click()
        const script = await (await source).text()
        expect(script).toContain('hanasand')
        await expect(page.locator('details[open] pre')).toHaveText(script)
        expect(page.url()).toBe(original)
        expect(downloads).toEqual([])
    })
}

import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const folder = 'test-output-tmp/landing'
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const base = process.argv[2] || 'http://127.0.0.1:48125/'
try {
  for (const width of [1280, 390, 768, 980, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 940 },
      reducedMotion: 'reduce',
    })
    page.setDefaultTimeout(9000)
    page.on('pageerror', (err) => console.error(err.message))
    await page.goto(base)
    await page.locator('#row').selectOption('L025')
    assert.equal(await page.locator('#sequence li').count(), 4)
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth)
    console.log('Layout', width, overflow)
    assert.equal(overflow, width)
    if (width === 1280) await page.screenshot({ path: folder + '/landing.png' })
    await page.locator('a[href="#proof"].primary').click()
    await page.locator('#fixedPage').evaluate((el) => el.decode())
    await page.mouse.move(0, 0)
    if (width === 1280 || width === 390)
      await page.locator('#proof').screenshot({ path: folder + '/proof' + width + '.png' })
    await page.locator('#letter').click()
    assert.match(await page.locator('#fixedPage').getAttribute('src'), /holdout2/)
    await page.locator('#fixedPage').evaluate((el) => el.decode())
    await page.locator('#a4').click()
    assert.match(await page.locator('#fixedPage').getAttribute('src'), /after2/)
    if (width === 1280) {
      for (const name of ['before', 'after', 'holdout']) {
        const response = await page.request.get(new URL('northwind/' + name + '.pdf', base).href)
        assert.equal((await response.body()).subarray(0, 5).toString(), '%PDF-')
      }
    }
    await page.locator('#repoName').fill('owner/..')
    await page.locator('#setupButton').click()
    await page.waitForFunction(() =>
      document.querySelector('#setupResult').textContent.includes('Invalid'),
    )
    if (width === 1280) {
      await page.locator('#repoName').fill('SahilRakhaiya05/foldline-invoice-demo')
      await page.route('https://github.com/**', (route) =>
        route.fulfill({ contentType: 'text/plain', body: 'GitHub editor' }),
      )
      await page.locator('#setupButton').click()
      await page.waitForURL('https://github.com/**')
      const link = new URL(page.url())
      assert.equal(link.searchParams.get('filename'), '.github/workflows/document-qa.yml')
      assert.match(link.searchParams.get('value'), /uses: SahilRakhaiya05\/Foldline@[0-9a-f]{40}/)
    }
    await page.close()
  }
} finally {
  await browser.close()
}

import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    await page.goto('http://127.0.0.1:' + (process.env.FOLDLINE_PORT || 48125))
    await page.locator('#page[src]').waitFor({ timeout: 8000 })
    await page.locator('#line').selectOption({ index: 0 })
    await page.locator('#locate').press('Enter')
    await page.locator('#highlight').waitFor({ timeout: 5000 })
    assert.equal(await page.locator('#handoffs li').count(), 6)
    await page.locator('#after').click({ timeout: 5000 })
    await page.locator('#next').click({ timeout: 5000 })
    assert.equal(await page.locator('#number').textContent(), 'Page 2 / 2')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    assert.equal(
      (await page.request.get(await page.locator('#download').evaluate((a) => a.href))).status(),
      200,
    )
    console.log(width, await page.locator('#headline').textContent())
  }
} finally {
  await browser.close()
}

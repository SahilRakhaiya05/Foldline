import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const base = 'http://127.0.0.1:' + (process.env.FOLDLINE_PORT || 48125)
    await page.goto(base)
    await page.locator('#row').selectOption('L025', { timeout: 8000 })
    assert.equal(await page.locator('#sequence li').count(), 4)
    assert.equal(await page.locator('#where').textContent(), 'Page 2 · L025')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await page.locator('#jump').click()
    await page.locator('#zoom').waitFor({ timeout: 6000 })
    assert.match(await page.locator('#caption').textContent(), /L025/)
    await page.goto(base + '/desk')
    const runs = await (await page.request.get(new URL('/api/runs', page.url()).href)).json()
    const run = runs.find((r) =>
      r.cases.some((c) => c.after?.pass && c.after.pages > 1 && c.before?.missing.length),
    )
    assert.ok(run, 'Run a multi-page demo before checking the UI')
    const sample = run.cases.find(
      (c) => c.after?.pass && c.after.pages > 1 && c.before?.missing.length,
    )
    await page.locator('#runs').selectOption(run.id)
    await page.locator('#cases').selectOption(sample.id)
    await page.locator('#page[src]').waitFor({ timeout: 8000 })
    await page.locator('#line').selectOption({ index: 0 })
    await page.locator('#locate').press('Enter')
    await page.locator('#highlight').waitFor({ timeout: 5000 })
    assert.equal(await page.locator('#handoffs li').count(), 6)
    await page.locator('#after').click({ timeout: 5000 })
    await page.locator('#next').click({ timeout: 5000 })
    assert.equal(await page.locator('#number').textContent(), 'Page 2 / ' + sample.after.pages)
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

import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { canonicalStyle } from '../src/repo/agents.mjs'
import { inspectDocument, insertStyle } from '../src/repo/render.mjs'
import { discover } from '../src/repo/discover.mjs'
import { verdict, eligible } from '../src/repo/pipeline.mjs'

test('discover tracked invoice and reject unrelated CSS', () => {
  const invoice = discover(process.cwd()).find(
    (item) => item.file === 'examples/storefront/invoice.html',
  )
  assert.equal(invoice.kind, 'invoice')
  assert.equal(invoice.format, 'html')
  assert.throws(() => canonicalStyle('body', 'height:auto'))
  assert.throws(() => canonicalStyle('.items', 'height:auto; display:none'))
})
test('Chrome detects a clipped invoice, verifies A4 and Letter, and blocks an incorrect total', async (t) => {
  const root = process.cwd()
  const job = {
    file: 'examples/storefront/invoice.html',
    format: 'html',
    required: ['FL-1024', '$1327.80'],
  }
  const dir = mkdtempSync(join(tmpdir(), 'foldline-print-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const source = readFileSync(job.file, 'utf8')
  const render = (source, stage, format) =>
    inspectDocument({ root, source, stage, dir, browser, job, format })
  const before = await render(source, 'before')
  assert.ok(eligible(before))
  assert.ok(before.requiredMissing.includes('FL-1024'))
  const candidate = insertStyle(
    source,
    canonicalStyle(before.selector, 'max-height:none;overflow:visible;height:auto'),
  )
  for (const format of ['Letter', 'A4']) {
    const after = await render(candidate, format, format)
    assert.equal(verdict(after), 'PASS')
    assert.equal(after.screenHash, before.screenHash)
  }
  const wrong = await render(source.replace('$1327.80', '$1327.81'), 'invalid')
  assert.equal(verdict(wrong), 'TOTAL MISMATCH')
  assert.equal(eligible(wrong), false)
})

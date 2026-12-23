import { executable } from '../integrations/tools.mjs'
import { execFile } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { localFile } from './discover.mjs'
import { atomic } from '../evidence/store.mjs'

export const hash = (data) => createHash('sha256').update(data).digest('hex')
const script = fileURLToPath(new URL('measure.py', import.meta.url))
const origin = 'https://foldline.invalid'
function measure(file, text, required) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      executable('python'),
      [script],
      { cwd: dirname(file), timeout: 45000, windowsHide: true },
      (err, stdout) => {
        if (err)
          return reject(new Error('Document extraction failed or exceeded limits', { cause: err }))
        try {
          resolve(JSON.parse(stdout))
        } catch (error) {
          reject(error)
        }
      },
    )
    child.stdin.on('error', reject)
    child.stdin.end(JSON.stringify({ text, required }))
  })
}
function pageFacts() {
  const candidates = []
  for (const el of document.querySelectorAll('body *')) {
    const style = getComputedStyle(el)
    if (
      el.scrollHeight <= el.clientHeight + 2 ||
      !['auto', 'hidden', 'scroll', 'clip'].includes(style.overflowY)
    )
      continue
    const options = [el.id && '#' + el.id, ...Array.from(el.classList, (c) => '.' + c)]
    const selector = options.find(
      (s) => /^[#.][a-zA-Z_][\w-]{0,70}$/.test(s) && document.querySelectorAll(s).length === 1,
    )
    if (selector) candidates.push(selector)
  }
  const amounts = [...document.querySelectorAll('[data-line-total]')]
  const total = document.querySelector('[data-invoice-total]')
  const cents = (node) => {
    const value = node?.innerText.trim().replace(/^[$€£]/, '')
    return /^\d{1,9}\.\d{2}$/.test(value) ? Number(value.replace('.', '')) : Number.NaN
  }
  const amountCheck =
    amounts.length || total
      ? Boolean(
          total && amounts.length && amounts.reduce((sum, n) => sum + cents(n), 0) === cents(total),
        )
      : null
  return {
    text: document.body.innerText,
    selector: candidates.length === 1 ? candidates[0] : null,
    amountCheck,
    scripts: document.scripts.length,
    missingAlt: [...document.images].filter((img) => !img.hasAttribute('alt')).length,
    horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 2,
  }
}
async function respond(route, root, url, source, blocked) {
  const req = route.request()
  const target = new URL(req.url())
  if (req.isNavigationRequest() && req.url() === url)
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: source })
  const file = decodeURIComponent(target.pathname.slice(1))
  if (
    target.origin === origin &&
    ['stylesheet', 'image', 'font'].includes(req.resourceType()) &&
    /\.(css|jpg|jpeg|png|webp|woff2?)$/i.test(file)
  ) {
    try {
      return await route.fulfill({ path: localFile(root, file) })
    } catch {
      /* missing resource */
    }
  }
  blocked.add(req.url())
  return route.abort()
}
export async function inspectDocument({ browser, root, job, dir, stage, source, format = 'A4' }) {
  const folder = join(dir, stage)
  mkdirSync(folder, { recursive: true })
  let file = join(folder, 'print.pdf')
  let facts = { text: '' }
  if (job.format === 'html') {
    const page = await browser.newPage({
      javaScriptEnabled: false,
      serviceWorkers: 'block',
      viewport: { width: 1240, height: 900 },
    })
    try {
      const url = origin + '/' + job.file.split('/').map(encodeURIComponent).join('/')
      const blocked = new Set()
      await page.route('**/*', (route) => respond(route, root, url, source, blocked))
      await page.goto(url, { waitUntil: 'load', timeout: 20000 })
      await page.evaluate(() => document.fonts.ready)
      facts = await page.evaluate(pageFacts)
      await page.screenshot({ path: join(folder, 'screen.png') })
      await page.pdf({
        path: file,
        printBackground: true,
        format,
        margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' },
      })
      facts.blocked = blocked.size
    } finally {
      await page.close()
    }
  } else {
    file = join(folder, 'document' + extname(job.file).toLowerCase())
    copyFileSync(localFile(root, job.file), file)
  }
  const { text, ...screen } = facts
  const metrics = await measure(file, text, job.required)
  const result = {
    ...metrics,
    ...screen,
    screenHash: hash(text),
    artifactHash: hash(readFileSync(file)),
    paper: job.format === 'html' ? format : null,
  }
  result.pass = metrics.pass && screen.amountCheck !== false
  atomic(join(dir, stage + '.json'), result)
  return result
}
export function insertStyle(source, css) {
  if (!/<\/head\s*>/i.test(source) || source.includes('data-foldline'))
    throw new Error('No unambiguous insertion point')
  const lf = source.includes('\r\n') ? '\r\n' : '\n'
  return source.replace(
    /<\/head\s*>/i,
    (closing) => '<style data-foldline>' + lf + css + lf + '</style>' + lf + closing,
  )
}

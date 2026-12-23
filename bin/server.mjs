import { setupRequest } from '../src/desk/install.mjs'
const setup = process.argv.includes('--setup')
import { repositoryCatalog } from '../src/desk/repositories.mjs'
let documents = new Map()
import { readExample } from '../src/evidence/example.mjs'
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'

import { assetsFor } from '../src/desk/assets.mjs'
import { summarize } from '../src/evidence/ledger.mjs'
import { morningReport } from '../src/evidence/report.mjs'
const RUNS_DIR = path.resolve(process.env.FOLDLINE_RUNS || 'runs')

let assets = assetsFor([])

const MIME = {
  '.yml': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.patch': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.pdf': 'application/pdf',
}

await fs.mkdir(RUNS_DIR, { recursive: true })
const read = async (file) => JSON.parse(await fs.readFile(file, 'utf8'))
async function caseData(dir, id, job) {
  const folder = path.join(dir, job.id)
  const result = { id: job.id, path: '/runs/' + id + '/' + job.id }
  for (const k of [
    'input',
    'diagnosis',
    'gate',
    'before',
    'after',
    'holdout',
    'patch',
    'review',
    'done',
  ]) {
    result[k] = await read(path.join(folder, k + '.json')).catch(() => null)
    if (k !== 'after' && result[k]?.rows) delete result[k].rows
  }
  return result
}
async function getRun(id, base = RUNS_DIR) {
  const dir = path.join(base, id)
  const m = await read(path.join(dir, 'manifest.json'))
  if (m.id !== id || !m.queue.every((job) => /^C[0-9]{3}$/.test(job.id)))
    throw new Error('Invalid manifest')
  const lines = await fs.readFile(path.join(dir, 'events.jsonl'), 'utf8')
  m.events = lines
    .trim()
    .split('\n')

    .map((l) => JSON.parse(l))
  m.cases = (await Promise.all(m.queue.map((j) => caseData(dir, id, j)))).filter((c) => c.input)
  m.report = morningReport(m)
  if (m.mode === 'night' && m.completed) {
    try {
      m.audit = summarize(m, m.events)
    } catch {
      m.audit = { uninterruptedNight: false }
    }
  }
  m.metrics = {
    resumes: m.events.filter((e) => e.event === 'run.resume').length,
    errors: m.events.filter((e) => e.event === 'tirion.error').length,
    ready: m.cases.filter((c) => c.done?.decision === 'REVIEW').length,
  }
  m.events = m.events.slice(-30)
  return m
}
async function catalog() {
  const dirs = (await fs.readdir(RUNS_DIR)).filter((name) => /^[a-zA-Z0-9_-]+$/.test(name))
  const runs = (await Promise.all(dirs.map((d) => getRun(d).catch(() => null)))).filter(Boolean)
  runs.sort((a, b) => Date.parse(b.started) - Date.parse(a.started))
  const files = assetsFor(runs, RUNS_DIR)
  const recordedId = 'crash-1797962768507'
  if (!runs.some((run) => run.id === recordedId)) {
    const recorded = await getRun(recordedId, 'evidence')
    recorded.recorded = true
    runs.push(recorded)
    for (const [key, file] of assetsFor([recorded], path.resolve('evidence'))) files.set(key, file)
  }
  assets = files
  return runs
}
async function sendFile(res, file) {
  const data = await fs.readFile(file)
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] })
  res.end(data)
}
const server = http.createServer(async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; frame-ancestors 'none'",
    )
    const url = new URL(req.url, 'http://127.0.0.1:48125')
    const route = url.pathname
    if (setup && route === '/api/install')
      return await setupRequest(req, res, server.address().port)
    if (setup && route === '/') {
      const html = await fs.readFile(assets.get('/'), 'utf8')
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(html.replace('<body>', '<body data-setup>'))
    }
    if (assets.has(route)) return await sendFile(res, assets.get(route))
    if (documents.has(route)) return await sendFile(res, documents.get(route))
    if (route === '/api/repositories') {
      const { files, scans } = await repositoryCatalog()
      documents = files
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify(scans))
    }
    if (route === '/api/example') {
      const example = await readExample()
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify(example))
    }
    if (route === '/api/runs') {
      const runs = await catalog()
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify(runs))
    }
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(err.message)
  }
  res.writeHead(404)
  res.end()
})
server.listen(setup ? 0 : Number(process.env.FOLDLINE_PORT || 48125), '127.0.0.1', () => {
  console.log('Foldline http://127.0.0.1:' + server.address().port + (setup ? '/#install' : ''))
  if (setup)
    console.log(
      'GitHub installation enabled on this loopback address. Close with Ctrl+C after setup.',
    )
})

import {
  mkdirSync,
  readFileSync,
  appendFileSync,
  existsSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs'
import { resolve, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { revision } from '../src/integrations/revision.mjs'
import { execute } from '../src/workflow/case.mjs'
import { atomic } from '../src/evidence/store.mjs'
import { decide } from '../src/agents/decision.mjs'

import { importOrder } from '../src/inspection/orders.mjs'
const now = () => new Date().toISOString()
const load = (file) => JSON.parse(readFileSync(file, 'utf8'))
const [mode = 'demo', arg, paper = 'A4'] = process.argv.slice(2)
const given = mode === 'order' ? undefined : arg
if (mode === 'order' && (!arg || !['A4', 'Letter'].includes(paper)))
  throw new Error('Use order FILE.json [A4|Letter]')
if (!['demo', 'night', 'resume', 'order'].includes(mode) || (mode === 'resume' && !given))
  throw new Error('Use demo, night, or resume RUN_ID')
const id = given || mode + '-' + now().replace(/\D/g, '')
if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw new Error('Invalid run ID')
const root = resolve('runs', id)
mkdirSync(root, { recursive: true })
const file = join(root, 'manifest.json')
const lock = join(root, 'runner.pid')
function log(event, details = {}) {
  const line = JSON.stringify({
    at: now(),
    elapsedProcessMs: Math.floor(performance.now()),
    event,
    ...details,
  })
  appendFileSync(join(root, 'events.jsonl'), line + '\n', { flush: true })
  console.log(line)
}
function acquire() {
  if (existsSync(lock)) {
    const pid = Number(readFileSync(lock, 'utf8'))
    try {
      process.kill(pid, 0)
      throw new Error('Run already active')
    } catch (e) {
      if (e.code !== 'ESRCH') throw e
    }
    unlinkSync(lock)
  }
  writeFileSync(lock, String(process.pid), { flag: 'wx' })
}
function plan() {
  if (mode === 'resume') return load(file)
  if (existsSync(file)) throw new Error('ID exists. Use resume.')
  const queue = Array.from({ length: mode === 'night' ? 38 : 1 }, (_, i) => ({
    id: 'C' + String(i + 1).padStart(3, '0'),
    count: mode === 'demo' ? 25 : 16 + ((i * 23) % 71),
    seed: i + 1,
    format: i % 2 === 0 ? 'A4' : 'Letter',
  }))
  if (mode === 'order') {
    const items = importOrder(load(arg))
    queue[0] = { id: 'C001', seed: 1, format: paper, count: items.length, items }
  }
  const m = { id, mode, started: now(), revision: revision(), queue, gate: 'PENDING' }
  atomic(file, m)
  return m
}
async function processCase(m, job, index) {
  const dir = join(root, job.id)
  const done = join(dir, 'done.json')
  if (existsSync(done)) return
  const due = Date.parse(m.started) + index * 600000
  if (due > Date.now()) {
    log('scheduled', { caseId: job.id, due: new Date(due).toISOString() })
    await wait(Math.max(0, due - Date.now()))
  }
  if (m.revision !== revision()) throw new Error('Source revision changed')
  mkdirSync(dir, { recursive: true })
  const event = (name, fields) => log(name, { caseId: job.id, ...fields })
  const inputFile = join(dir, 'input.json')
  const input = existsSync(inputFile) ? load(inputFile) : { ...job, revision: m.revision }
  atomic(inputFile, input)
  if (JSON.stringify(input) !== JSON.stringify({ ...job, revision: m.revision }))
    throw new Error('Saved input changed')
  await execute(dir, input, event)
  const gate = load(join(dir, 'gate.json'))
  m.gate = gate.status
  atomic(file, m)
  const evidence = Object.fromEntries(
    ['before', 'after', 'holdout', 'review', 'patch'].map((k) => [k, load(join(dir, k + '.json'))]),
  )
  const verdict = decide({ ...evidence, input, gate, revision: m.revision })
  const result = {
    at: now(),
    ...verdict,
    found: evidence.after.found,
    expected: evidence.after.expected,
  }
  atomic(done, result)
  event('case.done', result)
}
async function run() {
  const m = plan()
  if (m.completed) throw new Error('This run already finished.')
  log(mode === 'resume' ? 'run.resume' : 'run.start', {
    id,
    mode: m.mode,
    revision: m.revision,
    pid: process.pid,
  })
  for (const [index, job] of m.queue.entries()) {
    try {
      await processCase(m, job, index)
    } catch (err) {
      log('case.failed', { caseId: job.id, message: err.message.slice(0, 450) })
      if (m.mode !== 'night' || m.revision !== revision()) throw err
    }
  }
  m.completed = now()
  m.finished = m.queue.filter((j) => existsSync(join(root, j.id, 'done.json'))).length
  atomic(file, m)
  log('run.end', {
    finished: m.finished,
    planned: m.queue.length,
    elapsedMs: Date.parse(m.completed) - Date.parse(m.started),
  })
}
acquire()
try {
  await run()
} finally {
  unlinkSync(lock)
}

import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { read } from '../src/evidence/store.mjs'
import { summarize } from '../src/evidence/ledger.mjs'
import { sourceOrder } from '../src/inspection/orders.mjs'
const id = process.argv[2]
if (!id) throw new Error('Pass a run ID or evidence directory')
const base = id.startsWith('evidence/') ? 'evidence' : 'runs'
const parent = resolve(base === 'runs' ? process.env.FOLDLINE_RUNS || base : base)
const name = readdirSync(parent, { withFileTypes: true }).find(
  (f) => f.isDirectory() && f.name === id.replace(/^evidence\//, ''),
)?.name
if (!name) throw new Error('Unknown run')
const dir = join(parent, name)
const m = read(join(dir, 'manifest.json'))
const events = readFileSync(join(dir, 'events.jsonl'), 'utf8')
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line))
const report = summarize(m, events)
let checked = 0
for (const e of events.filter((x) => x.event === 'case.done' && x.verified)) {
  const job = m.queue.find((j) => j.id === e.caseId)
  assert.match(job.id, /^C\d{3}$/)
  const folder = join(dir, job.id)
  if (!existsSync(folder)) continue
  for (const stage of ['after', 'holdout']) {
    const result = read(join(folder, stage + '.json'))
    const expected = sourceOrder(job, job.count + (stage === 'holdout' ? 3 : 0))
    assert.deepEqual(read(join(folder, stage, 'order.json')), expected)
    assert.deepEqual(
      result.rows.map(({ id, sku, qty }) => ({ id, sku, qty })),
      expected.map(({ id, sku, qty }) => ({ id, sku, qty })),
    )
    assert.ok(result.pass && result.screenPass)
  }
  checked++
}
console.log(JSON.stringify({ ...report, verifiedOrdersWithLocalFiles: checked }, null, 2))
if (!report.complete || (m.mode === 'night' && !report.uninterruptedNight)) process.exitCode = 1

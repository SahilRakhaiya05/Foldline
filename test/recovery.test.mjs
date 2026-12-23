import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { saveCheckpoint, loadCheckpoint } from '../src/evidence/checkpoint.mjs'
import { summarize } from '../src/evidence/ledger.mjs'
test('resume validates both the case input and saved patch', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'foldline-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const input = { id: 'C001', count: 16 }
  writeFileSync(join(dir, 'input.json'), JSON.stringify(input))
  writeFileSync(join(dir, 'patch.json'), '{}')
  const checkpoint = { state: { input } }
  saveCheckpoint(dir, checkpoint)
  assert.deepEqual(loadCheckpoint(dir, { count: 16, id: 'C001' }), checkpoint)
  assert.throws(() => loadCheckpoint(dir, { ...input, count: 17 }), /input mismatch/)
  writeFileSync(join(dir, 'patch.json'), 'changed')
  assert.throws(() => loadCheckpoint(dir, input), /patch.json/)
})
const m = {
  id: 'demo',
  mode: 'demo',
  revision: 'abc',
  queue: [{ id: 'C001', count: 25 }],
  finished: 1,
  completed: true,
}
const stamp = { at: '2026-01-01T00:00:00Z', caseId: 'C001' }
const events = [
  { ...stamp, event: 'run.start', id: m.id, revision: m.revision },
  { ...stamp, event: 'sonar.checked', revision: m.revision, status: 'OK' },
  { ...stamp, event: 'case.done', decision: 'REVIEW', verified: true, reviewed: true, found: 25 },
  { ...stamp, event: 'run.end', finished: 1, planned: 1 },
]
test('a completed demo cannot count as an overnight run', () => {
  const report = summarize(m, events)
  assert.equal(report.complete, true)
  assert.equal(report.uninterruptedNight, false)
})
test('an audit rejects missing gate evidence, duplicates and backward clocks', () => {
  assert.throws(
    () =>
      summarize(
        m,
        events.filter((e) => e.event !== 'sonar.checked'),
      ),
    /Unsupported/,
  )
  assert.throws(() => summarize(m, [...events, events[2]]), /repeated/)
  assert.throws(() => summarize(m, [...events, { at: '2024-01-01' }]), /time/)
})

test('a wall-clock jump or a long gap defeats the continuity check', () => {
  const sample = { ...m, mode: 'night' }
  const timeline = Array.from({ length: 38 }, (_, i) => ({
    at: new Date(1767225600000 + i * 600000).toISOString(),
    elapsedProcessMs: i * 600000,
    event: 'scheduled',
  }))
  Object.assign(timeline[0], events[0])
  const last = timeline.at(-1)
  const decisions = events
    .slice(1)
    .map((e) => ({ ...e, at: last.at, elapsedProcessMs: last.elapsedProcessMs }))
  const log = [...timeline, ...decisions]
  assert.equal(summarize(sample, log).uninterruptedNight, true)
  assert.equal(
    summarize(
      sample,
      log.filter((_, i) => i !== 3),
    ).uninterruptedNight,
    false,
  )
  assert.equal(
    summarize(sample, [...log.slice(0, -1), { ...log.at(-1), elapsedProcessMs: 1000 }])
      .uninterruptedNight,
    false,
  )
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readExample } from '../src/evidence/example.mjs'
import { runFacts, recoverySteps } from '../public/facts.js'

test('drill files reproduce the exact recovery order and held decision', async () => {
  const { proof, events, after, before } = await readExample()
  const steps = recoverySteps(events, proof)
  assert.equal(steps.length, 4)
  assert.match(steps.at(-1).detail, /HOLD/)
  assert.equal(before.missing.length, 14)
  assert.equal(after.rows.at(-1).page, 2)
  assert.notEqual(proof.stop.pid, proof.restart.pid)
  assert.throws(
    () =>
      recoverySteps(
        events.filter((e) => e.event !== 'omega.resume'),
        proof,
      ),
    /sequence/,
  )
})
test('landing metrics separate recorded, incomplete, verified and held work', () => {
  const sample = {
    recorded: true,
    started: '2026-12-23',
    cases: [],
    queue: [],
    metrics: {},
    id: 'demo',
  }
  const shift = {
    mode: 'night',
    started: '2026-12-22',
    id: 'live',
    metrics: { errors: 1 },
    queue: [{}, {}, {}],
    cases: [
      { done: { decision: 'HOLD', verified: true }, before: { missing: ['L012', 'L013'] } },
      { before: { missing: ['L012'] } },
    ],
  }
  const facts = runFacts([sample, shift])
  assert.equal(facts.id, 'live')
  assert.equal(facts.held, 1)
  assert.equal(facts.ready, 0)
  assert.equal(facts.checked, 1)
  assert.equal(facts.total, 3)
  assert.equal(facts.recovered, 2)
  assert.equal(runFacts([sample]).recorded, true)
  assert.equal(runFacts([]), null)
})

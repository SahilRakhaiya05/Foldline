import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decide, canReflow } from '../src/agents/decision.mjs'
const evidence = (n) => ({
  screenPass: true,
  pass: true,
  found: n,
  expected: n,
  missing: [],
  duplicates: [],
  wrong: [],
  unexpected: [],
  invisible: false,
  orderChanged: false,
  emptyPages: false,
})
const good = () => ({
  revision: 'abc',
  gate: { status: 'OK', revision: 'abc' },
  input: { count: 25 },
  before: { ...evidence(25), pass: false, missing: ['L025'], found: 24, rows: [{ id: 'L001' }] },
  after: evidence(25),
  holdout: evidence(28),
  review: { source: 'Tirion', text: 'Check this change.' },
  patch: { css: '@media print {.row {break-inside:avoid}}' },
})
test('only independently verified cases reach human review', () =>
  assert.equal(decide(good()).decision, 'REVIEW'))
for (const [field, value] of Object.entries({
  found: 24,
  missing: ['L001'],
  wrong: ['L005'],
  orderChanged: true,
  invisible: true,
  unexpected: ['L099'],
  emptyPages: true,
  duplicates: ['L001'],
  screenPass: false,
})) {
  test('reject inconsistent replay · ' + field, () => {
    const data = good()
    data.after[field] = value
    assert.equal(decide(data).verified, false)
  })
}
test('stale Sonar analysis cannot promote an otherwise successful replay', () => {
  const data = good()
  data.gate.revision = 'other'
  const verdict = decide(data)
  assert.ok(verdict.verified)
  assert.equal(verdict.decision, 'HOLD')
})
test('missing evidence or review holds the case', () => {
  for (const key of Object.keys(good())) {
    const data = good()
    delete data[key]
    assert.equal(decide(data).decision, 'HOLD', key)
  }
})
test('CSS is inappropriate for an order mismatch', () => {
  const data = good().before
  assert.ok(canReflow(data))
  data.wrong = ['L003']
  assert.equal(canReflow(data), false)
})

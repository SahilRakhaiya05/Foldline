import test from 'node:test'
import assert from 'node:assert/strict'
import { importOrder, sourceOrder } from '../src/inspection/orders.mjs'
import { morningReport } from '../src/evidence/report.mjs'
const item = { sku: 'SKU456', name: 'Parcel   labels', qty: 5 }
test('imports preserve quantities and append three independent holdout lines', () => {
  const job = { items: importOrder([item, item]), count: 2, seed: 1 }
  const rows = sourceOrder(job, 5)
  assert.equal(rows.length, 5)
  assert.deepEqual(rows.slice(0, 2), job.items)
  assert.equal(rows[2].id, 'L003')
  assert.equal(rows[0].name, 'Parcel labels')
})
test('invalid inputs never reach Chrome', () => {
  for (const items of [
    [],
    [null],
    [{ ...item, qty: 0 }],
    [{ ...item, sku: 'bar' }],
    [{ ...item, name: '' }],
  ])
    assert.throws(() => importOrder(items))
})
test('morning report counts unscheduled work and omits descriptions', () => {
  const report = morningReport({ queue: [{ id: 'C001', count: 2, items: [item] }] })
  assert.match(report, /Unresolved\*\* 1/)
  assert.doesNotMatch(report, /Parcel/)
})

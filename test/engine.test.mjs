import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { inspect, makeOrder } from '../src/inspection/engine.mjs'
const css = '@media print { .pick-list {height:auto;overflow:visible} .row {break-inside:avoid} }'
test('a scrollable dispatch list loses rows on paper and reflows with print styles', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'foldline-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const order = makeOrder(50, 3)
  assert.deepEqual(order, makeOrder(50, 3))
  for (const [stage, sheet] of [
    ['before', ''],
    ['after', css],
  ]) {
    const r = await inspect(order, sheet, join(dir, stage))
    console.log(stage, r.found, r.expected, r.pages, r.pass, r.missing.slice(0, 3))
    assert.equal(r.screenPass, true)
    assert.equal(r.pass, stage === 'after')
    if (stage === 'before') assert.ok(r.missing.length > 0)
    else
      assert.deepEqual(
        r.rows.map((a) => a.id),
        order.map((a) => a.id),
      )
  }
})

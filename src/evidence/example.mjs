import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

export async function readExample() {
  const baseDir = join('evidence', 'crash-1797962768507')

  const [recovery, events, before, after, holdout, order] = await Promise.all([
    readFile(join(baseDir, 'recovery.json'), 'utf-8'),
    readFile(join(baseDir, 'events.jsonl'), 'utf-8'),
    readFile(join(baseDir, 'C001', 'before.json'), 'utf-8'),
    readFile(join(baseDir, 'C001', 'after.json'), 'utf-8'),
    readFile(join(baseDir, 'C001', 'holdout.json'), 'utf-8'),
    readFile(join(baseDir, 'C001', 'after', 'order.json'), 'utf-8'),
  ])

  const proof = JSON.parse(recovery)
  const beforeData = JSON.parse(before)
  const afterData = JSON.parse(after)
  const holdoutData = JSON.parse(holdout)
  const orderData = JSON.parse(order)

  const beforePrint = await readFile(join(baseDir, 'C001', 'before', 'print.pdf'))
  const patchJson = await readFile(join(baseDir, 'C001', 'patch.json'))

  const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

  assert.deepEqual(proof.saved, proof.after, 'Evidence changed across restart')
  assert.strictEqual(sha256(beforePrint), proof.saved[0])
  assert.strictEqual(sha256(patchJson), proof.saved[1])

  assert.strictEqual(orderData.length, afterData.rows.length)
  for (let i = 0; i < orderData.length; i++) {
    assert.strictEqual(orderData[i].id, afterData.rows[i].id)
    assert.strictEqual(orderData[i].sku, afterData.rows[i].sku)
    assert.strictEqual(orderData[i].qty, afterData.rows[i].qty)
  }

  return {
    proof,
    events: events
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line)),
    before: beforeData,
    after: afterData,
    holdout: holdoutData,
    order: orderData,
  }
}

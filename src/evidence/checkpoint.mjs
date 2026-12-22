import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { atomic, read } from './store.mjs'

const files = [
  'input.json',
  'diagnosis.json',
  'patch.json',
  'gate.json',
  'review.json',
  ...['before', 'after', 'holdout'].flatMap((stage) => [
    stage + '.json',
    stage + '/order.json',
    stage + '/print.pdf',
  ]),
]
function digest(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}
export function saveCheckpoint(dir, checkpoint) {
  const evidence = {}
  for (const name of files) {
    const file = join(dir, name)
    if (existsSync(file)) evidence[name] = digest(file)
  }
  atomic(join(dir, 'checkpoint.json'), { checkpoint, evidence })
}
export function loadCheckpoint(dir, input) {
  const file = join(dir, 'checkpoint.json')
  if (!existsSync(file)) return null
  const { checkpoint, evidence } = read(file)
  if (!isDeepStrictEqual(checkpoint?.state?.input, input) || !evidence?.['input.json'])
    throw new Error('Checkpoint input mismatch')
  for (const name of files) {
    if (evidence[name] && evidence[name] !== digest(join(dir, name)))
      throw new Error('Changed since checkpoint: ' + name)
  }
  return checkpoint
}

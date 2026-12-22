import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'

const id = 'crash-' + Date.now()
const root = 'runs/' + id + '/'
const digest = (file) =>
  createHash('sha256')
    .update(readFileSync(root + 'C001/' + file))
    .digest('hex')
const proof = () => ['before/print.pdf', 'patch.json'].map(digest)
async function invoke(mode) {
  const child = spawn(process.execPath, ['bin/shift.mjs', mode, id], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const lines = createInterface({ input: child.stdout })
  let interrupted = false
  lines.on('line', (line) => {
    console.log(line)
    const row = JSON.parse(line)
    if (mode === 'demo' && row.event === 'checkpoint' && row.next.includes('verify')) {
      interrupted = child.kill('SIGKILL')
    }
  })
  const [code, signal] = await once(child, 'exit')
  return { code, signal, pid: child.pid, interrupted, at: new Date().toISOString() }
}
const stop = await invoke('demo')
assert.ok(stop.interrupted)
assert.notEqual(stop.code, 0)
const saved = proof()
console.log('Killed process', stop.pid, 'after durable repair. Restarting with', id)
const restart = await invoke('resume')
assert.equal(restart.code, 0)
assert.deepEqual(proof(), saved)
const events = readFileSync(root + 'events.jsonl', 'utf8')
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s))
assert.equal(events.filter((e) => e.event === 'before.start').length, 1)
assert.equal(events.filter((e) => e.event === 'repair.saved').length, 1)
const resumed = events.slice(events.findIndex((e) => e.event === 'run.resume'))
assert.ok(resumed.some((e) => e.event === 'omega.resume' && e.next.includes('verify')))
assert.ok(!resumed.some((e) => e.event === 'tirion.start' && e.role === 'repair'))
assert.ok(resumed.some((e) => e.event === 'case.done' && e.verified))
writeFileSync(
  root + 'recovery.json',
  JSON.stringify({ id, stop, restart, saved, after: proof() }, null, 2),
)
console.log('Recovery verified', id)

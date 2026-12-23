import { join } from 'node:path'
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { createTwoFilesPatch } from 'diff'
import { atomic, read } from '../evidence/store.mjs'
import { runRepair } from './agents.mjs'
import { readGate } from '../integrations/gate.mjs'
import { inspectDocument, insertStyle, hash } from './render.mjs'
import { localFile } from './discover.mjs'

export function verdict(result) {
  if (result.amountCheck === false) return 'TOTAL MISMATCH'
  if (result.blankPages.length || result.replacementGlyphs) return 'CHECK CONTENT'
  if (!result.comparable) return 'NEEDS EXPECTATIONS'
  if (!result.pass) return 'CONTENT LOSS'
  if (result.scripts || result.blocked || result.missingAlt || result.horizontalOverflow)
    return 'CHECK LAYOUT'
  return 'PASS'
}
export function eligible(before) {
  return (
    verdict(before) === 'CONTENT LOSS' &&
    before.missingCount > 0 &&
    !!before.selector &&
    !before.scripts &&
    !before.blocked &&
    !before.missingAlt &&
    !before.horizontalOverflow
  )
}
const summarize = (r) => ({
  found: r.found,
  expected: r.expected,
  pages: r.pages,
  pass: r.pass,
  paper: r.paper,
})
export async function inspectCase({ root, browser, job, dir, log, config }) {
  if (job.format === 'absent') return { decision: 'MISSING FILE' }
  if (['template', 'binary', 'skipped'].includes(job.format)) return { decision: 'NEEDS EXPORT' }
  const path = localFile(root, job.file)
  const source = job.format === 'html' ? readFileSync(path, 'utf8') : ''
  const run = (stage, html, format) =>
    inspectDocument({ root, browser, job, dir, stage, source: html, format })
  const before = await run('before', source, 'A4')
  log('measured', summarize(before))
  const decision = verdict(before)
  const canRepair = job.format === 'html' && eligible(before)
  const result = { decision, before, canRepair }
  if (!config.repair || !canRepair) return result
  const input = {
    id: job.id,
    revision: config.revision,
    selector: before.selector,
    sourceHash: hash(source),
  }
  atomic(join(dir, 'input.json'), input)
  const verify = async (css) => {
    if (css === 'ESCALATE') return { status: 'Manual repair required' }
    if (read(join(dir, 'patch.json')).css !== css) throw new Error('Patch differs from the handoff')
    const changed = insertStyle(source, css)
    const after = await run('after', changed, 'A4')
    const holdout = await run('holdout', changed, 'Letter')
    const screenStable = [after, holdout].every((r) => r.screenHash === before.screenHash)
    const verified = screenStable && [after, holdout].every((r) => verdict(r) === 'PASS')
    if (verified) {
      const patch = createTwoFilesPatch('a/' + job.file, 'b/' + job.file, source, changed)
      writeFileSync(join(dir, 'change.patch'), patch)
      writeFileSync(join(dir, 'candidate.html'), changed)
    }
    log('replayed', { verified, screenStable })
    return { verified, screenStable, after: summarize(after), holdout: summarize(holdout) }
  }
  const quality = async () => {
    const gate = await readGate(config.revision, config.sonar)
    atomic(join(dir, 'gate.json'), gate)
    log('gate', { status: gate.status })
    return { status: gate.status, revision: gate.revision }
  }
  try {
    await runRepair({ dir, input, log, before, verify, quality })
  } catch (error) {
    log('workflow.error', { message: error.message.slice(0, 180) })
    return { ...result, decision: 'WORKFLOW FAILED' }
  }
  for (const key of ['after', 'holdout', 'patch', 'gate', 'review', 'diagnosis']) {
    const f = join(dir, key + '.json')
    if (existsSync(f)) result[key] = read(f)
  }
  result.verified = existsSync(join(dir, 'change.patch'))
  result.decision =
    result.verified &&
    result.gate?.status === 'OK' &&
    result.gate.revision === input.revision &&
    result.review?.text
      ? 'REVIEW'
      : 'HOLD'
  return result
}

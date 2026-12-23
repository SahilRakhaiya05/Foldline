import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { read } from '../evidence/store.mjs'
import { hash, insertStyle } from './render.mjs'
import { canonicalStyle } from './agents.mjs'
import { eligible, verdict } from './pipeline.mjs'

export function verifyProposal(dir, item, source) {
  const input = read(join(dir, 'input.json'))
  assert.equal(input.sourceHash, hash(source), 'Source differs from the inspected checkout')
  assert.ok(eligible(item.before) && item.verified, 'A verified repair is required')
  assert.equal(input.selector, item.before.selector)
  const css = read(join(dir, 'patch.json')).css
  const values = css.match(/\{\s*([^{}]+?)\s*\}\s*\}$/)?.[1]
  assert.ok(values)
  assert.equal(css, canonicalStyle(input.selector, values))
  const candidate = insertStyle(source, css)
  assert.equal(readFileSync(join(dir, 'candidate.html'), 'utf8'), candidate)
  for (const stage of ['before', 'after', 'holdout']) {
    const result = read(join(dir, stage + '.json'))
    assert.deepEqual(result, item[stage])
    assert.equal(result.screenHash, item.before.screenHash)
    assert.equal(hash(readFileSync(join(dir, stage, 'print.pdf'))), result.artifactHash)
    if (stage !== 'before') assert.equal(verdict(result), 'PASS')
  }
  assert.ok(item.after.paper === 'A4' && item.holdout.paper === 'Letter')
  return candidate
}
export function proofBody(report, item, links) {
  const rows = ['before', 'after', 'holdout'].map((key, index) => {
    const r = item[key]
    const label = ['Original', 'Repair', 'Holdout'][index]
    const name = links ? '[' + label + '](' + links + '/' + key + '.pdf)' : label
    return [
      name,
      r.paper,
      r.found + ' / ' + r.expected,
      r.pages,
      r.requiredMissing.length,
      r.artifactHash,
    ].join(' | ')
  })
  return [
    '## Foldline print repair',
    'A scrolling list loses text in the original print. Tirion proposed a print-only style for the measured container. Omega coordinated the replay and review.',
    '',
    'Source commit ' + report.revision + ' · ' + item.file,
    '',
    'Document | Paper | Matched tokens | Pages | Missing anchors | PDF SHA-256',
    '---|---|---|---|---|---',
    ...rows,
    '',
    'The screen text digest stayed unchanged on both replays. Token counts can miss ordering or layout errors. Inspect the page breaks before merging.',
    '',
    'Base SonarQube analysis ' +
      item.gate.analysisId +
      ' · ' +
      item.gate.status +
      '. Check the new branch separately before merge.',
    '',
    'No automatic merge.',
  ].join('\n')
}

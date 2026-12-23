import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { readGate } from '../integrations/gate.mjs'
import { atomic } from '../evidence/store.mjs'

export function includeMissing(files, rules) {
  const tracked = new Set(files.map((job) => job.file))
  const absent = Object.keys(rules)
    .filter((file) => !tracked.has(file))
    .map((file) => ({ file, kind: 'expected', format: 'absent' }))
  return [...files, ...absent]
}
const failures = new Set([
  'CONTENT LOSS',
  'CHECK CONTENT',
  'TOTAL MISMATCH',
  'MISSING FILE',
  'ERROR',
  'WORKFLOW FAILED',
])
function metrics(m) {
  if (!m) return null
  const { paper, found, expected, missingCount, pages, artifactHash } = m
  return {
    paper,
    found,
    expected,
    missingCount,
    pages,
    artifactHash,
    missingAnchors: m.requiredMissing.length,
    blankPages: m.blankPages.length,
  }
}
export function publicReport(report) {
  const items = report.results.map((r) => ({
    file: r.file,
    id: r.id,
    format: r.format,
    decision: r.decision,
    eligible: !!r.canRepair,
    verified: !!r.verified,
    gate: r.gate?.status,
    before: metrics(r.before),
    after: metrics(r.after),
    holdout: metrics(r.holdout),
  }))
  return {
    id: report.id,
    revision: report.revision,
    summary: {
      total: items.length,
      findings: items.filter((r) => failures.has(r.decision)).length,
      passed: items.filter((r) => r.decision === 'PASS').length,
      eligible: items.filter((r) => r.eligible).length,
      verified: items.filter((r) => r.verified).length,
      errors: items.filter((r) => ['ERROR', 'WORKFLOW FAILED'].includes(r.decision)).length,
    },
    items,
  }
}

function fileLabel(file) {
  return file
    .replaceAll(/[^\p{L}\p{N}._ /-]/gu, (c) => '%' + c.codePointAt(0).toString(16).toUpperCase())
    .slice(0, 200)
}
export function markdown(report) {
  const { total, passed, eligible, verified, errors } = report.summary
  const table = report.items
    .slice(0, 100)
    .map((r) =>
      [
        r.id,
        '<code>' + fileLabel(r.file) + '</code>',
        r.decision,
        r.before?.missingCount ?? '—',
        r.before?.missingAnchors ?? '—',
        r.verified ? 'A4 + Letter' : '—',
        r.gate ?? '—',
      ].join(' | '),
    )
  return [
    '## Foldline · ' + report.revision.slice(0, 12),
    total +
      ' documents · ' +
      passed +
      ' pass · ' +
      eligible +
      ' repairable · ' +
      verified +
      ' verified · ' +
      errors +
      ' errors',
    '',
    total
      ? 'ID | File | Decision | Missing tokens | Missing phrases | Replay | Sonar'
      : 'No supported tracked documents found.',
    total ? '---|---|---|---|---|---|---' : '',
    ...table,
    '',
    'Download the report for all rows and file hashes. NEEDS EXPECTATIONS means add required phrases to foldline.json. NEEDS EXPORT means supply a static export.',
    'Only a verified HTML print fix on the default branch can be proposed. Review page breaks before merging.',
    '',
  ].join('\n')
}

export function summaryFolder(sha) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Expected the exact Git commit')
  return join('repository-runs', 'summary', sha)
}
export function saveReport(config) {
  const folder = summaryFolder(config.revision)
  const safe = publicReport(config)
  mkdirSync(folder, { recursive: true })
  atomic(join(folder, 'report.json'), safe)
  const md = markdown(safe)
  writeFileSync(join(folder, 'report.md'), md)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md)
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      'eligible=' + safe.summary.eligible + '\nfindings=' + safe.summary.findings + '\n',
    )
  return safe.summary
}
export async function waitForGate(revision, project, lookup = readGate, pause = sleep) {
  for (let i = 0; ; i++) {
    const gate = await lookup(revision, project)
    if (!['STALE', 'UNAVAILABLE'].includes(gate.status) || i === 12) return gate
    await pause(10000)
  }
}
export function matchingPull(pulls, branch, file) {
  return pulls.find(
    (p) =>
      !p.isCrossRepository &&
      p.baseRefName === branch &&
      p.headRefName.startsWith('foldline/') &&
      p.title === 'Restore clipped print content in ' + file,
  )
}
export function publishable(report, sha) {
  if (!report.completed || report.revision !== sha)
    throw new Error('Expected completed inspection of this exact commit')
  if (report.results.some((r) => ['ERROR', 'WORKFLOW FAILED'].includes(r.decision)))
    throw new Error('Resolve inspection errors before publishing')
  return report.results.filter(
    (r) =>
      r.verified &&
      r.decision === 'REVIEW' &&
      r.gate?.status === 'OK' &&
      r.gate.revision === sha &&
      r.review?.text,
  )
}

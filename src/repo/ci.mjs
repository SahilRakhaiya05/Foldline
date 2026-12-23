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

// GitHub App installations use job permissions. The human push flag does not
// represent those scopes. GitHub still enforces contents and PR write access.
export function publisherMatches(repo, revision, env = process.env) {
  if (env.GITHUB_ACTIONS !== 'true') return repo.permissions?.push === true
  return Boolean(
    env.GH_TOKEN &&
    env.GITHUB_SERVER_URL === 'https://github.com' &&
    ['push', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME) &&
    /^\d+$/.test(env.GITHUB_RUN_ID ?? '') &&
    env.GITHUB_REPOSITORY === repo.full_name &&
    env.GITHUB_REPOSITORY_ID === String(repo.id) &&
    env.GITHUB_REF === 'refs/heads/' + repo.default_branch &&
    env.GITHUB_SHA === revision,
  )
}

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  publisherMatches,
  includeMissing,
  publicReport,
  markdown,
  matchingPull,
  publishable,
  waitForGate,
} from '../src/repo/ci.mjs'
const revision = 'a'.repeat(40)
const safe = {
  file: 'receipt.html',
  decision: 'REVIEW',
  verified: true,
  gate: { status: 'OK', revision },
  review: { text: 'internal' },
}
test('actions proof keeps counts, strips raw text and escapes filenames', () => {
  const report = publicReport({
    revision,
    results: [
      {
        ...safe,
        id: 'D001',
        file: '@user|<img>\n::warning::.html',
        required: ['internal'],
        before: {
          examples: ['internal'],
          requiredMissing: ['internal'],
          blankPages: [],
          missingCount: 12,
          artifactHash: 'abc',
        },
      },
      { decision: 'NEEDS EXPORT', id: 'D002', file: 'bill.vue' },
    ],
  })
  assert.doesNotMatch(JSON.stringify(report), /internal/)
  assert.equal(report.items[0].before.missingAnchors, 1)
  assert.equal(report.items[0].before.artifactHash, 'abc')
  assert.doesNotMatch(markdown(report), /@user|<img>|::warning::/)
  assert.match(markdown({ revision, summary: { total: 0 }, items: [] }), /No supported tracked/)
})
test('only verified and reviewed repairs on the same green base are considered', () => {
  const results = [
    safe,
    { ...safe, verified: false },
    { ...safe, decision: 'HOLD' },
    { ...safe, review: null },
    { ...safe, gate: { status: 'STALE', revision } },
    { ...safe, gate: { status: 'OK', revision: 'other' } },
  ]
  const report = { completed: true, revision, results }
  assert.deepEqual(publishable(report, revision), [safe])
  assert.throws(() => publishable(report, 'other'))
  assert.throws(() => publishable({ ...report, completed: false }, revision))
  assert.throws(() => publishable({ ...report, results: [safe, { decision: 'ERROR' }] }, revision))
})
test('duplicate checks distinguish the file, base branch and remote', () => {
  const pr = {
    headRefName: 'foldline/123',
    baseRefName: 'main',
    title: 'Restore clipped print content in receipt.html',
  }
  assert.equal(matchingPull([pr], 'main', 'receipt.html'), pr)
  assert.equal(matchingPull([pr], 'main', 'new.html'), undefined)
  assert.equal(matchingPull([pr], 'dev', 'receipt.html'), undefined)
  assert.equal(
    matchingPull([{ ...pr, isCrossRepository: true }], 'main', 'receipt.html'),
    undefined,
  )
})
test('wait for the matching analysis with a bounded retry', async () => {
  const queue = ['STALE', 'UNAVAILABLE', 'OK']
  let count = 0
  const pause = async () => {
    count++
  }
  const result = await waitForGate(revision, 'key', async () => ({ status: queue.shift() }), pause)
  assert.equal(result.status, 'OK')
  assert.equal(count, 2)
  const stale = await waitForGate(revision, 'key', async () => ({ status: 'STALE' }), pause)
  assert.equal(stale.status, 'STALE')
  assert.equal(count, 14)
})

test('a deleted expected document is a finding and never opens arbitrary paths', () => {
  const rows = includeMissing([{ file: 'a.md' }], { 'a.md': {}, 'gone.pdf': {} })
  assert.deepEqual(rows[1], { file: 'gone.pdf', kind: 'expected', format: 'absent' })
  const report = publicReport({ revision, results: [{ ...rows[1], decision: 'MISSING FILE' }] })
  assert.equal(report.summary.findings, 1)
  assert.equal(report.summary.eligible, 0)
})

test('a job token is scoped to one push while local publishing still requires push access', () => {
  const repo = {
    id: 123,
    full_name: 'team/shop',
    default_branch: 'main',
    permissions: { push: false },
  }
  const job = {
    GITHUB_ACTIONS: 'true',
    GH_TOKEN: 'test',
    GITHUB_REPOSITORY_ID: '123',
    GITHUB_REPOSITORY: 'team/shop',
    GITHUB_RUN_ID: '1234',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_SHA: revision,
    GITHUB_SERVER_URL: 'https://github.com',
    GITHUB_EVENT_NAME: 'push',
  }
  assert.equal(publisherMatches(repo, revision, job), true)
  assert.equal(publisherMatches(repo, revision, {}), false)
  assert.equal(publisherMatches({ ...repo, permissions: { push: true } }, revision, {}), true)
  for (const [name, value] of Object.entries({
    GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_REPOSITORY: 'fork/shop',
    GITHUB_REPOSITORY_ID: '321',
    GITHUB_REF: 'refs/heads/topic',
    GITHUB_SHA: 'older',
    GH_TOKEN: '',
  })) {
    assert.equal(publisherMatches(repo, revision, { ...job, [name]: value }), false)
  }
})

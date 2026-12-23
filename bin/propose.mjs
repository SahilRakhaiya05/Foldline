import { parseArgs } from 'node:util'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { read } from '../src/evidence/store.mjs'
import { readGate } from '../src/integrations/gate.mjs'
import { executable } from '../src/integrations/tools.mjs'
import { checkoutRoot, git, localFile, discover } from '../src/repo/discover.mjs'
import { matchingPull, publisherMatches } from '../src/repo/ci.mjs'
import { proofBody, verifyProposal } from '../src/repo/proposal.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    publish: { type: 'boolean' },
    'include-pdfs': { type: 'boolean' },
    repo: { type: 'string' },
  },
})
const [checkout, id, caseId] = positionals
assert.ok(
  checkout && /^repo-\d{13}$/.test(id) && /^D\d{3}$/.test(caseId),
  'Use propose -- CHECKOUT RUN_ID D001',
)
const root = checkoutRoot(checkout)
const folder = resolve('repository-runs')
const run = readdirSync(folder, { withFileTypes: true }).find(
  (d) => d.isDirectory() && d.name === id,
)
assert.ok(run)
const base = join(folder, run.name)
const report = read(join(base, 'report.json'))
assert.equal(report.id, id)
const item = report.results.find((r) => r.id === caseId)
assert.ok(item?.verified && report.completed, 'Only completed, verified changes can be proposed')
assert.match(item.file, /^[\w./-]+\.html?$/i)
const dir = join(base, item.id)
assert.equal(git(root, 'rev-parse', 'HEAD'), report.revision, 'Run again on the latest source')
assert.equal(git(root, 'status', '--porcelain', '--untracked-files=no'), '', 'Use a clean checkout')
const tracked = discover(root).find((r) => r.format === 'html' && r.file === item.file)
assert.ok(tracked, 'Only a tracked HTML source can be proposed')
const source = readFileSync(localFile(root, tracked.file), 'utf8')
const candidate = verifyProposal(dir, item, source)
writeFileSync(join(dir, 'proposal.md'), proofBody(report, item))
console.log('Proof prepared locally in proposal.md')
if (values.publish) await publish()

function api(endpoint, body) {
  const args = ['api', endpoint]
  if (body) args.push('--method', 'POST', '--input', '-')
  return JSON.parse(
    execFileSync(executable('gh'), args, {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 45000,
      input: body ? JSON.stringify(body) : undefined,
    }),
  )
}
function createEntry(endpoint, path, bytes) {
  const blob = api(endpoint + '/git/blobs', {
    content: bytes.toString('base64'),
    encoding: 'base64',
  })
  return { path, mode: '100644', type: 'blob', sha: blob.sha }
}
async function publish() {
  const origin = git(root, 'remote', 'get-url', 'origin').replace(/\.git$/, '')
  const slug = origin.match(/^(?:https:\/\/github\.com\/|git@github\.com:)([\w-]+\/[\w.-]+)$/)?.[1]
  assert.ok(slug && slug === values.repo, 'Origin must match --repo')
  assert.equal(item.decision, 'REVIEW', 'HOLD blocks publication')
  const gate = await readGate(report.revision, report.sonar)
  assert.equal(gate.status, 'OK', 'A fresh matching SonarQube gate is required')
  const endpoint = 'repos/' + slug
  const repo = api(endpoint)
  assert.ok(
    publisherMatches(repo, report.revision),
    'Expected maintainer access or the originating default-branch workflow',
  )
  const parent = api(endpoint + '/commits/' + encodeURIComponent(repo.default_branch))
  assert.equal(parent.sha, report.revision, 'Remote changed. Inspect again.')
  const open = JSON.parse(
    execFileSync(
      executable('gh'),
      [
        'pr',
        'list',
        '--repo',
        slug,
        '--state',
        'open',
        '--limit',
        '1000',
        '--json',
        'title,baseRefName,headRefName,isCrossRepository,url',
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 45000 },
    ),
  )
  const existing = matchingPull(open, repo.default_branch, item.file)
  if (existing) {
    console.log('Already proposed', existing.url)
    return
  }
  const remote = api(endpoint + '/contents/' + item.file + '?ref=' + parent.sha)
  const text = Buffer.from(remote.content, 'base64').toString('utf8')
  assert.ok(
    text.replaceAll('\r\n', '\n') === source.replaceAll('\r\n', '\n'),
    'Remote content differs',
  )
  const proposed = text.includes('\r\n') ? candidate : candidate.replaceAll('\r\n', '\n')
  const entries = [createEntry(endpoint, item.file, Buffer.from(proposed))]
  const proofPath = 'foldline-proof/' + id + '/' + caseId
  if (values['include-pdfs']) {
    for (const stage of ['before', 'after', 'holdout']) {
      entries.push(
        createEntry(
          endpoint,
          proofPath + '/' + stage + '.pdf',
          readFileSync(join(dir, stage, 'print.pdf')),
        ),
      )
    }
  }
  const tree = api(endpoint + '/git/trees', { base_tree: parent.commit.tree.sha, tree: entries })
  const commit = api(endpoint + '/git/commits', {
    message: 'Restore clipped document text in print',
    parents: [parent.sha],
    tree: tree.sha,
  })
  const branch = 'foldline/' + id + '-' + caseId
  api(endpoint + '/git/refs', { ref: 'refs/heads/' + branch, sha: commit.sha })
  const links = values['include-pdfs']
    ? 'https://github.com/' + slug + '/blob/' + commit.sha + '/' + proofPath
    : null
  const pr = api(endpoint + '/pulls', {
    title: 'Restore clipped print content in ' + item.file,
    head: branch,
    base: repo.default_branch,
    draft: true,
    body: proofBody(report, item, links) + runLinks(slug),
  })
  writeFileSync(
    join(dir, 'pull-request.json'),
    JSON.stringify({ url: pr.html_url, revision: commit.sha }),
  )
  console.log('Draft PR', pr.html_url)
}

function runLinks(slug) {
  if (process.env.GITHUB_REPOSITORY !== slug || !/^\d+$/.test(process.env.GITHUB_RUN_ID ?? ''))
    return ''
  return (
    '\n\n[GitHub Actions evidence](https://github.com/' +
    slug +
    '/actions/runs/' +
    process.env.GITHUB_RUN_ID +
    ') · [SonarQube Cloud](https://sonarcloud.io/dashboard?id=' +
    encodeURIComponent(report.sonar) +
    ')'
  )
}

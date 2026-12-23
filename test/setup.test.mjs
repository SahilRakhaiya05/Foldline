import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { normalizeRepo, editorUrl } from '../public/install-url.js'
import { installWorkflow, setupRequest } from '../src/desk/install.mjs'
import { verifyNorthwind } from '../src/evidence/northwind.mjs'
const yaml = readFileSync('.github/workflows/document-qa.yml', 'utf8')
const config = { slug: 'studio/orders', branch: 'main' }
const base = 'repos/' + config.slug
function fixture(files = {}) {
  const writes = []
  const api = async (path, body, method = 'PUT') => {
    if (body) {
      writes.push({ path, body, method })
      return { commit: { sha: 'abc1234' } }
    }
    if (path === base)
      return {
        full_name: config.slug,
        permissions: { push: true, admin: true },
        default_branch: config.branch,
      }
    if (path.endsWith('/commits/main')) return { sha: 'abc' }
    if (path.endsWith('/permissions/workflow'))
      return { default_workflow_permissions: 'read', can_approve_pull_request_reviews: false }
    return files[path] ?? null
  }
  return { api, writes }
}
test('GitHub setup supplies the exact workflow in the requested branch editor', () => {
  const url = new URL(editorUrl('https://github.com/studio/orders.git', 'release/v1', yaml))
  assert.equal(url.origin, 'https://github.com')
  assert.equal(url.pathname, '/studio/orders/new/release/v1')
  assert.equal(url.searchParams.get('value'), yaml)
  assert.equal(url.searchParams.get('filename'), '.github/workflows/document-qa.yml')
  for (const bad of [
    'foo/..',
    'x/.',
    'http://evil.test/x',
    'other/x/y',
    'x/a?test',
    'x/a#b',
    'owner/hello%0a',
  ])
    assert.throws(() => normalizeRepo(bad))
  assert.throws(() => editorUrl(config.slug, '../topic', yaml))
})
test('default installation creates one workflow and leaves permissions unchanged', async () => {
  const { api, writes } = fixture()
  await installWorkflow(config, api)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].path, base + '/contents/.github/workflows/document-qa.yml')
  assert.equal(Buffer.from(writes[0].body.content, 'base64').toString(), yaml)
  assert.equal(writes[0].body.sha, undefined)
})
test('existing custom file, changed branch and stale Sonar gate prevent setup writes', async () => {
  const { api, writes } = fixture({
    [base + '/contents/.github/workflows/document-qa.yml?ref=main']: {
      type: 'file',
      content: 'YQ==',
    },
  })
  await assert.rejects(installWorkflow(config, api), /different/)
  await assert.rejects(installWorkflow({ ...config, branch: 'dev' }, api), /default branch/)
  assert.equal(writes.length, 0)
  const clean = fixture()
  await assert.rejects(
    installWorkflow({ ...config, repairs: true, sonar: 'studio_orders' }, clean.api, async () => ({
      status: 'STALE',
    })),
    /STALE/,
  )
  assert.equal(clean.writes.length, 0)
})
test('opt-in setup targets the default branch and dispatches after configuration', async () => {
  const { api, writes } = fixture()
  await installWorkflow({ ...config, repairs: true, sonar: 'studio_orders' }, api, async () => ({
    status: 'OK',
    revision: 'abc',
  }))
  assert.deepEqual(
    writes.map((w) => w.method),
    ['PUT', 'PUT', 'POST', 'PUT', 'POST', 'POST', 'POST'],
  )
  assert.deepEqual(writes[2].body, { name: 'main', type: 'branch' })
  assert.equal(writes[3].body.default_workflow_permissions, 'read')
  assert.equal(writes[5].body.name, 'FOLDLINE_REPAIR')
  assert.equal(writes.at(-1).body.ref, 'main')
})
test('the installer rejects cross-site requests', async () => {
  let status
  await setupRequest(
    { method: 'POST', headers: { host: '127.0.0.1:12', origin: 'https://example.org' } },
    {
      writeHead(code) {
        status = code
      },
      end() {},
    },
    12,
    () => assert.fail(),
  )
  assert.equal(status, 403)
})
test('archived Northwind PDFs match the bot PR and its measured run', async () => {
  const row = await verifyNorthwind()
  assert.equal(row.before.missingCount, 125)
  assert.equal(row.holdout.paper, 'Letter')
})

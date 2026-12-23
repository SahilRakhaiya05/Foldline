import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync, rmSync, mkdtempSync, symlinkSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { executable } from '../src/integrations/tools.mjs'
function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'foldline-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  execFileSync(executable('git'), ['init', '--quiet', dir])
  return dir
}
function install(dir) {
  return spawnSync(process.execPath, ['bin/install.mjs', dir], {
    encoding: 'utf8',
    env: { ...process.env, FOLDLINE_WORKSPACE: tmpdir() },
  })
}
test('a new repository gets a pinned workflow once and retains local edits', (t) => {
  const dir = sandbox(t)
  const target = join(dir, '.github/workflows/document-qa.yml')
  assert.equal(install(dir).status, 0)
  const content = readFileSync(target, 'utf8')
  assert.match(content, /push:/)
  assert.match(content, /uses: SahilRakhaiya05\/Foldline@[0-9a-f]{40}/)
  assert.match(content, /github.ref_name == github.event.repository.default_branch/)
  assert.match(content, /environment: foldline-repair/)
  assert.match(content, /vars.FOLDLINE_INCLUDE_PDFS/)
  assert.match(content, /persist-credentials: false/)
  assert.equal(new Set(content.match(/SahilRakhaiya05\/Foldline@[0-9a-f]{40}/g)).size, 1)
  assert.match(install(dir).stdout, /Already installed/)
  writeFileSync(target, 'custom workflow')
  assert.notEqual(install(dir).status, 0)
  assert.equal(readFileSync(target, 'utf8'), 'custom workflow')
})
test('refuse a redirected workflow directory', (t) => {
  const dir = sandbox(t)
  mkdirSync(join(dir, 'elsewhere'))
  symlinkSync(join(dir, 'elsewhere'), join(dir, '.github'), 'junction')
  assert.notEqual(install(dir).status, 0)
})

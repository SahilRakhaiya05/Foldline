import { parseArgs } from 'node:util'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, realpathSync, rmSync, mkdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { executable } from '../src/integrations/tools.mjs'
import { summaryFolder } from '../src/repo/ci.mjs'
import { read, atomic } from '../src/evidence/store.mjs'

const {
  positionals: [slug],
  values,
} = parseArgs({
  allowPositionals: true,
  options: {
    sonar: { type: 'string' },
    once: { type: 'boolean' },
    publish: { type: 'boolean' },
    stop: { type: 'boolean' },
  },
})
if (
  !/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_][a-z0-9_.-]{0,99}$/i.test(slug ?? '') ||
  (!values.sonar && !values.stop)
)
  throw new Error('Usage: npm run watch -- OWNER/REPO --sonar KEY [--once] [--publish]')
const data = resolve('repository-runs', 'watch-' + slug.replace('/', '+'))
mkdirSync(data, { recursive: true })
const control = join(data, 'worker.json')
if (values.stop) {
  atomic(control, { stop: true })
  console.log('Stop requested. The worker will finish the current operation.')
  process.exit(0)
}
function stopped() {
  return !values.once && read(control).pid !== process.pid
}
const gh = executable('gh')
function github(...args) {
  return execFileSync(gh, args, { encoding: 'utf8', timeout: 90000, windowsHide: true }).trim()
}
const project = JSON.parse(github('api', '--', 'repos/' + slug))
if (project.full_name !== slug || !project.permissions?.push)
  throw new Error('Use the exact name of a repository you maintain')
const state = join(data, values.publish ? 'published.json' : 'checked.json')
const temp = realpathSync(tmpdir())
function inspect(sha) {
  const workspace = mkdtempSync(join(temp, 'foldline-'))
  const root = join(workspace, 'target')
  const run = (...args) =>
    execFileSync(process.execPath, args, {
      stdio: 'inherit',
      windowsHide: true,
      env: { ...process.env, FOLDLINE_WORKSPACE: workspace, FOLDLINE_GH: gh },
    })
  try {
    github(
      'repo',
      'clone',
      project.full_name,
      root,
      '--',
      '--depth=1',
      '--no-tags',
      '--single-branch',
    )
    const actual = execFileSync(executable('git'), ['-C', root, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      windowsHide: true,
    }).trim()
    if (actual !== sha)
      throw new Error('Repository changed while cloning. Retry on the new revision.')
    run('bin/inspect.mjs', root, '--ci', '--repair', '--sonar', values.sonar)
    for (const file of ['report.md', 'report.json']) {
      copyFileSync(join(summaryFolder(sha), file), join(data, file))
    }
    if (stopped()) return
    if (values.publish) run('bin/publish.mjs', root, project.full_name, sha)
    atomic(state, { sha, sonar: values.sonar, at: new Date().toISOString() })
  } finally {
    if (dirname(workspace) === temp && realpathSync(workspace) === workspace)
      rmSync(workspace, { recursive: true, force: true, maxRetries: 3 })
  }
}
let attempt = { sha: '', count: 0 }
function check() {
  const sha = github(
    'api',
    'repos/' + project.full_name + '/commits/' + encodeURIComponent(project.default_branch),
    '--jq',
    '.sha',
  )
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Expected default branch commit')
  const previous = existsSync(state) ? read(state) : null
  if (!values.once && previous?.sha === sha && previous.sonar === values.sonar) return
  if (attempt.sha !== sha) attempt = { sha, count: 0 }
  if (attempt.count >= 3) return
  attempt.count++
  try {
    inspect(sha)
  } catch (error) {
    if (attempt.count === 3)
      console.error(
        'Paused this revision after three attempts. Retry with --once or push a new commit.',
      )
    throw error
  }
}
console.log(
  'Watching',
  slug,
  project.default_branch,
  values.publish ? 'with draft PRs' : 'local proof only',
  data,
)
if (!values.once) atomic(control, { pid: process.pid, started: new Date().toISOString() })
let failures = 0
do {
  try {
    check()
    failures = 0
  } catch (error) {
    if (values.once) throw error
    failures++
    console.error(new Date().toISOString(), error.message.slice(0, 180))
  }
  if (!values.once) await sleep(Math.min(900, 60 * 2 ** Math.min(4, failures)) * 1000)
} while (!values.once && !stopped())

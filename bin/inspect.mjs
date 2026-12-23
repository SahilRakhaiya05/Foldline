import { parseArgs } from 'node:util'
import { join, resolve } from 'node:path'
import { existsSync, mkdirSync, appendFileSync, writeFileSync, realpathSync } from 'node:fs'
import { chromium } from 'playwright'
import { checkoutRoot, discover, localFile, git } from '../src/repo/discover.mjs'
import { inspectCase } from '../src/repo/pipeline.mjs'
import { atomic, read } from '../src/evidence/store.mjs'

import { saveReport, waitForGate, includeMissing } from '../src/repo/ci.mjs'
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: 'string', multiple: true },
    repair: { type: 'boolean' },
    sonar: { type: 'string' },
    ci: { type: 'string' },
    list: { type: 'boolean' },
  },
})
if (positionals.length !== 1)
  throw new Error(
    'Usage: npm run inspect -- REPOSITORY [--list] [--file path] [--repair] [--sonar KEY]',
  )
const root = checkoutRoot(positionals[0])
if (realpathSync(git(root, 'rev-parse', '--show-toplevel')) !== root)
  throw new Error('Use the repository root')
const revision = git(root, 'rev-parse', 'HEAD')
const all = discover(root)
if (values.list) {
  console.table(all)
  process.exit(0)
}
const rules = existsSync(join(root, 'foldline.json'))
  ? read(localFile(root, 'foldline.json')).documents
  : {}
if (!rules || typeof rules !== 'object' || Array.isArray(rules))
  throw new Error('Expected a documents map in foldline.json')
const files = values.file
  ? values.file.map((f) => {
      const job = all.find((j) => j.file === f)
      if (!job) throw new Error('No supported tracked document at ' + f)
      return job
    })
  : includeMissing(all, rules)
if (!files.length && !values.ci) throw new Error('No candidate documents in this checkout')
const limit = values.ci ? 999 : 150
if (files.length > limit)
  throw new Error('More than ' + limit + ' candidates. Narrow the selection with --file')
if (values.ci && values.repair) {
  if (!values.sonar) throw new Error('Automatic repairs require a SonarQube Cloud project key')
  const gate = await waitForGate(revision, values.sonar)
  if (gate.status !== 'OK' || gate.revision !== revision)
    throw new Error('Repair paused. SonarQube gate ' + gate.status + ' for ' + revision)
}
const jobs = files.map((job, index) => {
  const required = rules?.[job.file]?.required ?? []
  if (
    !Array.isArray(required) ||
    !required.every((v) => typeof v === 'string' && v.trim() && v.length <= 200)
  )
    throw new Error('Invalid required text for ' + job.file)
  return { ...job, id: 'D' + String(index + 1).padStart(3, '0'), required }
})
const id = 'repo-' + Date.now()
const directory = resolve('repository-runs', id)
mkdirSync(directory, { recursive: true })
const config = {
  id,
  revision,
  repair: !!values.repair,
  sonar: values.sonar || null,
  started: new Date().toISOString(),
  planned: jobs.length,
  results: [],
}
const save = () => atomic(join(directory, 'report.json'), config)
save()
console.log('Inspection', id, revision)
let browser
try {
  for (const job of jobs) {
    const dir = join(directory, job.id)
    mkdirSync(dir)
    const log = (event, meta = {}) => {
      const entry = { at: new Date().toISOString(), event, id: job.id, ...meta }
      appendFileSync(join(directory, 'events.jsonl'), JSON.stringify(entry) + '\n', { flush: true })
      console.log(entry.at, job.id, event, meta.role || '')
    }
    let result
    try {
      if (git(root, 'rev-parse', 'HEAD') !== revision) throw new Error('Source revision changed')
      if (job.format === 'html' && !browser?.isConnected())
        browser = await chromium.launch({ channel: 'chrome', timeout: 35000 })
      result = await inspectCase({ root, browser, job, dir, log, config })
    } catch (error) {
      result = { decision: 'ERROR', error: error.message.slice(0, 180) }
      console.error(
        values.ci ? job.id : job.file,
        values.ci ? 'Could not inspect document' : result.error,
      )
    }
    config.results.push({ ...job, ...result })
    save()
    log('case.done', { decision: result.decision })
    console.log(
      values.ci ? job.id : job.file,
      result.decision,
      result.before?.missingCount ?? '-',
      'missing tokens',
    )
  }
} finally {
  await browser?.close()
}
config.completed = new Date().toISOString()
save()
const lines = config.results.map((r) =>
  [
    r.id,
    r.file,
    r.kind,
    r.decision,
    r.before?.missingCount ?? '-',
    r.verified ? 'A4 + Letter' : '-',
  ].join(' | '),
)
writeFileSync(
  join(directory, 'report.md'),
  [
    '# Repository print inspection',
    revision,
    '',
    'ID | File | Kind | Decision | Missing tokens | Verified patch',
    '---|---|---|---|---|---',
    ...lines,
  ].join('\n') + '\n',
)
if (config.results.some((r) => ['ERROR', 'WORKFLOW FAILED'].includes(r.decision)))
  process.exitCode = 1
if (values.ci) saveReport(config, resolve(values.ci))
console.log('Report', directory)

import { parseArgs } from 'node:util'
import { join, resolve } from 'node:path'
import { existsSync, mkdirSync, appendFileSync, writeFileSync, realpathSync } from 'node:fs'
import { chromium } from 'playwright'
import { checkoutRoot, discover, localFile, git } from '../src/repo/discover.mjs'
import { inspectCase } from '../src/repo/pipeline.mjs'
import { atomic, read } from '../src/evidence/store.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    file: { type: 'string', multiple: true },
    repair: { type: 'boolean' },
    sonar: { type: 'string' },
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
const files = values.file
  ? values.file.map((f) => {
      const job = all.find((j) => j.file === f)
      if (!job) throw new Error('No supported tracked document at ' + f)
      return job
    })
  : all
if (!files.length) throw new Error('No candidate documents in this checkout')
if (files.length > 150)
  throw new Error('More than 150 candidates. Narrow the selection with --file')
const rules = existsSync(join(root, 'foldline.json'))
  ? read(localFile(root, 'foldline.json')).documents
  : {}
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
      console.error(job.file, result.error)
    }
    config.results.push({ ...job, ...result })
    save()
    log('case.done', { decision: result.decision })
    console.log(job.file, result.decision, result.before?.missingCount ?? '-', 'missing tokens')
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
console.log('Report', directory)

import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { read } from '../src/evidence/store.mjs'
import { publishable, summaryFolder } from '../src/repo/ci.mjs'
const [root, slug, sha] = process.argv.slice(2)
const output = summaryFolder(sha)
const { id } = read(join(output, 'report.json'))
if (!/^repo-\d{13}$/.test(id)) throw new Error('Invalid inspection ID')
const report = read(join('repository-runs', id, 'report.json'))
const items = publishable(report, sha)
console.log(items.length, 'verified proposals on', sha)
const pdfArgs = process.env.FOLDLINE_INCLUDE_PDFS === 'true' ? ['--include-pdfs'] : []
for (const item of items) {
  execFileSync(
    process.execPath,
    ['bin/propose.mjs', root, id, item.id, '--publish', '--repo', slug, ...pdfArgs],
    { stdio: 'inherit', windowsHide: true },
  )
}

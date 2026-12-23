import { readdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
const root = resolve('repository-runs')
const stages = ['before', 'after', 'holdout']
const read = async (file) => JSON.parse(await readFile(file, 'utf8'))
export async function repositoryCatalog() {
  const folders = await readdir(root, { withFileTypes: true }).catch(() => [])
  const files = new Map()
  const scans = []
  const records = folders
    .filter((f) => f.isDirectory() && /^repo-\d{13}$/.test(f.name))
    .sort((a, b) => b.name.localeCompare(a.name))
    .slice(0, 30)
  const example = 'repo-1798040706103'
  if (!records.some((r) => r.name === example)) records.push({ name: example, example: true })
  for (const entry of records) {
    const dir = join(entry.example ? 'evidence' : root, entry.name)
    const report = await read(join(dir, 'report.json')).catch(() => null)
    if (!report || report.id !== entry.name) continue
    report.recorded = !!entry.example
    const base = '/inspection/' + entry.name
    if (report.completed) files.set(base + '/report.md', join(dir, 'report.md'))
    for (const item of report.results) {
      if (!/^D\d{3}$/.test(item.id)) continue
      const folder = join(dir, item.id)
      const pr = await read(join(folder, 'pull-request.json')).catch(() => null)
      if (pr?.url?.startsWith('https://github.com/')) item.pr = pr.url
      item.assets = base + '/' + item.id
      if (item.verified) files.set(item.assets + '/change.patch', join(folder, 'change.patch'))
      if (item.format !== 'html') continue
      for (const stage of stages.filter((key) => item[key])) {
        const last = join(folder, stage, 'last.png')
        if (existsSync(last)) {
          files.set(item.assets + '/' + stage + '-last.png', last)
          item[stage].lastPage = true
        }
        files.set(item.assets + '/' + stage + '.pdf', join(folder, stage, 'print.pdf'))
        files.set(item.assets + '/' + stage + '.png', join(folder, stage, 'preview.png'))
      }
    }
    scans.push(report)
  }
  return { files, scans }
}

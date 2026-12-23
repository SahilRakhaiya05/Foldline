import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
const root = resolve('repository-runs')
const stages = ['before', 'after', 'holdout']
const read = async (file) => JSON.parse(await readFile(file, 'utf8'))
export async function repositoryCatalog() {
  const folders = await readdir(root, { withFileTypes: true }).catch(() => [])
  const files = new Map()
  const scans = []
  for (const entry of folders
    .filter((f) => f.isDirectory() && /^repo-\d{13}$/.test(f.name))
    .sort((a, b) => b.name.localeCompare(a.name))
    .slice(0, 30)) {
    const dir = join(root, entry.name)
    const report = await read(join(dir, 'report.json')).catch(() => null)
    if (!report || report.id !== entry.name) continue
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
        files.set(item.assets + '/' + stage + '.pdf', join(folder, stage, 'print.pdf'))
        files.set(item.assets + '/' + stage + '.png', join(folder, stage, 'preview.png'))
      }
    }
    scans.push(report)
  }
  return { files, scans }
}

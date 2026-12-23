import { executable } from '../integrations/tools.mjs'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync, readdirSync } from 'node:fs'
import { resolve, extname, relative, isAbsolute, join, sep } from 'node:path'

const kinds = [
  ['invoice', /invoice|bill to/i],
  ['packing slip', /packing[ _-]*(slip|list)|dispatch/i],
  ['shipping label', /shipping[ _-]*label|tracking number/i],
  ['receipt', /receipt/i],
  ['financial statement', /statement|balance sheet|ledger/i],
  ['contract', /contract|agreement|signature/i],
  ['report', /report|summary/i],
]
const types = new Map(
  [
    ['html', 'html htm'],
    ['pdf', 'pdf'],
    ['text', 'md txt csv tsv'],
    ['office', 'docx xlsx pptx odt ods odp'],
    ['template', 'ejs hbs twig vue jsx tsx liquid jinja jinja2 njk mustache'],
    ['binary', 'doc xls ppt rtf pages numbers key'],
  ].flatMap(([type, list]) => list.split(' ').map((ext) => ['.' + ext, type])),
)
// Resolve repository names under a local workspace. Never follow a directory symlink.
export function checkoutRoot(requested) {
  const base = realpathSync(process.env.FOLDLINE_WORKSPACE || resolve('..'))
  const path = relative(base, resolve(requested))
  if (isAbsolute(path) || path.split(sep).includes('..'))
    throw new Error('Set FOLDLINE_WORKSPACE to the parent of the target checkout')
  let dir = base
  for (const component of path.split(sep).filter(Boolean)) {
    const folder = readdirSync(dir, { withFileTypes: true }).find(
      (d) => d.isDirectory() && d.name === component,
    )
    if (!folder) throw new Error('Choose an existing checkout without symbolic links')
    dir = join(dir, folder.name)
  }
  if (!readdirSync(dir).includes('.git')) throw new Error('Use a Git checkout root')
  return dir
}
export function git(root, ...args) {
  return execFileSync(executable('git'), args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
    maxBuffer: 16 * 1024 * 1024,
  }).trimEnd()
}
export function localFile(root, file) {
  const absolute = resolve(root, file)
  const rel = relative(realpathSync(root), realpathSync(absolute))
  const st = lstatSync(absolute)
  if (
    isAbsolute(rel) ||
    rel.split(/[\\/]/).includes('..') ||
    !st.isFile() ||
    st.isSymbolicLink() ||
    st.size > 2097152
  )
    throw new Error('Unsupported local file')
  return absolute
}
export function discover(root) {
  const files = git(root, 'ls-files', '-z').split('\0').filter(Boolean)
  const results = []
  for (const file of files) {
    const format = types.get(extname(file).toLowerCase())
    if (!format || /(^|\/)(?:\.|node_modules\/|dist\/|vendor\/|build\/)/.test(file)) continue
    let sample = ''
    try {
      const full = localFile(root, file)
      if (['html', 'text', 'template'].includes(format))
        sample = readFileSync(full, 'utf8').slice(0, 4096)
    } catch {
      results.push({ file, kind: 'unknown', format: 'skipped' })
      continue
    }
    const kind =
      kinds.find(([, pattern]) => pattern.test(file))?.[0] ||
      kinds.find(([, pattern]) => pattern.test(sample))?.[0] ||
      'generic'
    if (format === 'template' && kind === 'generic') continue
    results.push({ file, kind, format })
  }
  return results
}

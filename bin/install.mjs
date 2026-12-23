import { mkdirSync, lstatSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkoutRoot } from '../src/repo/discover.mjs'

function directory(path, create = false) {
  if (create && !lstatSync(path, { throwIfNoEntry: false })) mkdirSync(path)
  if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory())
    throw new Error('Expected a real directory at ' + path)
  return path
}
function install() {
  const targetDir = process.argv[2]
  if (!targetDir) throw new Error('Usage: node bin/install.mjs ../shop')
  const root = checkoutRoot(targetDir)
  directory(join(root, '.git'))
  const content = readFileSync(
    new URL('../.github/workflows/document-qa.yml', import.meta.url),
    'utf8',
  )
  const github = directory(join(root, '.github'), true)
  const workflows = directory(join(github, 'workflows'), true)
  const file = join(workflows, 'document-qa.yml')
  const existing = lstatSync(file, { throwIfNoEntry: false })
  if (existing) {
    if (
      !existing.isFile() ||
      readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== content.replaceAll('\r\n', '\n')
    )
      throw new Error('Workflow already exists. Review and update it manually.')
    console.log('Already installed', file)
    return
  }
  writeFileSync(file, content, { flag: 'wx' })
  console.log('Installed', file)
  console.log('In the target repository, review the workflow and run')
  console.log('  git add .github/workflows/document-qa.yml')
  console.log('  git commit -m "Check printed documents on push"')
  console.log('  git push')
  console.log(
    'For automatic repairs see https://github.com/SahilRakhaiya05/Foldline/blob/main/docs/github.md',
  )
}
install()

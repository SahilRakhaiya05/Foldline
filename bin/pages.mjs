import { recoverySteps } from '../public/facts.js'
import { mkdir, copyFile, readFile, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { assetsFor } from '../src/desk/assets.mjs'
import { readExample } from '../src/evidence/example.mjs'
import { verifyNorthwind } from '../src/evidence/northwind.mjs'

const out = 'site-output'
const repo = 'https://github.com/SahilRakhaiya05/Foldline'
const routes = assetsFor([])
await verifyNorthwind()
await mkdir(out, { recursive: true })
const files = [
  'mark.svg',
  'press.svg',
  'home.css',
  'home.js',
  'connect.js',
  'facts.js',
  'install-url.js',
  'document-qa.yml',
  'fonts/plex.woff2',
  'fonts/manrope.woff2',
  'fonts/instrument.woff2',
]
for (const route of routes.keys())
  if (route.startsWith('/northwind/') || route.startsWith('/sample/')) files.push(route.slice(1))
for (const dir of ['fonts', 'northwind', 'sample']) await mkdir(join(out, dir), { recursive: true })
for (const filename of files) await copyFile(routes.get('/' + filename), join(out, filename))
for (const file of await readdir('public/fonts'))
  if (file.endsWith('-LICENSE.txt'))
    await copyFile(join('public/fonts', file), join(out, 'fonts', file))

const html = (await readFile('public/home.html', 'utf8'))
  .replace('<body>', '<body data-static>')
  .replaceAll('href="/desk"', 'href="' + repo + '#get-started-in-a-minute"')
  .replaceAll('href="/repositories"', 'href="' + repo + '/blob/main/docs/repositories.md"')
  .replace('Proof desk →', 'Run the desk →')
  .replace('/home.js"', '/home.js?v=2"')
  .replaceAll('href="/', 'href="./')
  .replaceAll('src="/', 'src="./')
const { events, proof, order, before, after, holdout } = await readExample()
const data = {
  events: events
    .filter((e) => ['checkpoint', 'omega.resume', 'case.done'].includes(e.event))
    .map(({ event, next, at, found, expected, verified, decision }) => ({
      event,
      next,
      at,
      found,
      expected,
      verified,
      decision,
    })),
  proof: {
    saved: proof.saved,
    after: proof.after,
    stop: proof.stop,
    restart: proof.restart,
    id: proof.id,
  },
  order,
  before: { found: before.found, expected: before.expected, missing: before.missing },
  after: {
    found: after.found,
    expected: after.expected,
    rows: after.rows.map(({ id, page }) => ({ id, page })),
  },
  holdout: { expected: holdout.expected, found: holdout.found, pass: holdout.pass },
}
recoverySteps(data.events, data.proof)
await writeFile(join(out, 'example.json'), JSON.stringify(data))
await writeFile(join(out, 'index.html'), html)
await writeFile(
  join(out, 'fonts.css'),
  (await readFile('public/fonts.css', 'utf8')).replaceAll('url(/fonts/', 'url(./fonts/'),
)
console.log('Static demo ready in ' + out)

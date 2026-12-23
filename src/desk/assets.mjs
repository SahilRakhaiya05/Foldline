import { join, resolve } from 'node:path'

/**
 * Returns a map of URL strings to absolute file paths for run assets.
 * @param {Array<{id: string, cases: Array<{id: string, before: Object, after: Object, holdout: Object}>}>} runs
 * @returns {Map<string, string>}
 */
export function assetsFor(runs, runsDir = resolve('runs')) {
  const assets = new Map()
  const idRegex = /^[a-zA-Z0-9_-]+$/

  // Static routes
  const root = process.cwd()
  assets.set('/document-qa.yml', join(root, '.github', 'workflows', 'document-qa.yml'))
  for (const filename of [
    'before.pdf',
    'after.pdf',
    'holdout.pdf',
    'before1.png',
    'after2.png',
    'holdout2.png',
    'report.json',
  ]) {
    assets.set('/northwind/' + filename, join(root, 'evidence', 'northwind', filename))
  }
  assets.set('/repositories', join(root, 'public', 'repositories.html'))
  assets.set('/desk', join(root, 'public', 'index.html'))
  assets.set('/', join(root, 'public', 'home.html'))
  for (const file of [
    'repositories.css',
    'repositories.js',
    'home.css',
    'fonts.css',
    'home.js',
    'connect.js',
    'install-url.js',
    'facts.js',
    'mark.svg',
    'press.svg',
    'fonts/plex.woff2',
    'fonts/manrope.woff2',
    'fonts/instrument.woff2',
  ])
    assets.set('/' + file, join(root, 'public', file))
  for (const stage of ['before', 'after', 'holdout'])
    assets.set(
      '/sample/' + stage + '.pdf',
      join(root, 'evidence', 'crash-1797962768507', 'C001', stage, 'print.pdf'),
    )
  assets.set('/styles.css', join(root, 'public', 'styles.css'))
  assets.set('/dashboard.js', join(root, 'public', 'dashboard.js'))

  for (const run of runs || []) {
    if (!idRegex.test(run.id)) continue

    for (const c of run.cases || []) {
      if (!/^C\d{3}$/.test(c.id)) continue

      ;['before', 'after', 'holdout'].forEach((stage) => {
        const data = c[stage]
        if (!data || typeof data.pages !== 'number') return

        const base = `/runs/${run.id}/${c.id}/${stage}`
        const dir = resolve(runsDir, run.id, c.id, stage)

        assets.set(`${base}/screen.png`, join(dir, 'screen.png'))
        assets.set(`${base}/print.pdf`, join(dir, 'print.pdf'))
        assets.set(`${base}/order.json`, join(dir, 'order.json'))

        for (let i = 1; i <= data.pages; i++) {
          const fileName = `page-${i}.png`
          assets.set(`${base}/${fileName}`, join(dir, fileName))
        }
      })
    }
  }

  return assets
}

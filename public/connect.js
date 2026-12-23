import { normalizeRepo, editorUrl } from './install-url.js'
const el = (id) => document.getElementById(id)
function choosePaper(letter) {
  const file = letter ? 'holdout' : 'after'
  const paper = letter ? 'Letter' : 'A4'
  el('fixedPage').src = 'northwind/' + file + '2.png'
  el('fixedPage').alt =
    'Open repaired ' + paper + ' page 2. The last item is NW-2024, Recycled fill.'
  el('fixedLink').href = 'northwind/' + file + '.pdf#page=2'
  el('paper').textContent = paper
  el('paperNote').textContent =
    paper + ' · Page 2 shows the last ' + (letter ? 'seven' : 'six') + ' items and the balance.'
  el('a4').setAttribute('aria-pressed', String(!letter))
  el('letter').setAttribute('aria-pressed', String(letter))
}
el('a4').onclick = () => choosePaper(false)
el('letter').onclick = () => choosePaper(true)
const local = document.body.hasAttribute('data-setup')
const button = el('setupButton')
const result = el('setupResult')
if (local) {
  el('repairOption').hidden = false
  el('enableRepairs').onchange = () => {
    const on = el('enableRepairs').checked
    el('repairSettings').hidden = !on
    el('sonarKey').required = on
    el('setupHint').textContent = on
      ? 'The installer checks the current SonarQube gate before changing repository settings.'
      : 'Install read-only checks on the selected default branch.'
    button.textContent = on ? 'Install with draft PRs →' : 'Install workflow →'
  }
  el('setupHint').textContent =
    'This commits the read-only check workflow to the selected default branch with your GitHub CLI account. Existing files are preserved.'
  button.textContent = 'Install workflow →'
}
async function install(slug, branch) {
  const res = await fetch('/api/install', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Foldline-Setup': 'install' },
    body: JSON.stringify({
      slug,
      branch,
      repairs: el('enableRepairs').checked,
      sonar: el('sonarKey').value.trim(),
    }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.message)
  const link = document.createElement('a')
  link.href = 'https://github.com/' + slug + '/actions/workflows/document-qa.yml'
  link.textContent = 'View checks ↗'
  result.replaceChildren(data.message + ' ', link)
}
el('connect').addEventListener('submit', async (event) => {
  event.preventDefault()
  button.disabled = true
  result.textContent = 'Preparing workflow…'
  try {
    const slug = normalizeRepo(el('repoName').value)
    const branch = el('branchName').value.trim()
    const res = await fetch('document-qa.yml')
    if (!res.ok) throw new Error('Workflow unavailable. Use the setup guide.')
    const url = editorUrl(slug, branch, await res.text())
    if (local) await install(slug, branch)
    else {
      result.textContent = 'Review the workflow on GitHub, then commit it.'
      location.assign(url)
    }
  } catch (error) {
    result.textContent = error.message
  } finally {
    button.disabled = false
  }
})

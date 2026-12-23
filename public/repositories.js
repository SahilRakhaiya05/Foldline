const el = (id) => document.getElementById(id)
const select = el('scans')
let scans = []
let current
function text(tag, value) {
  const node = document.createElement(tag)
  node.textContent = value
  return node
}
function action(label, url) {
  const a = text('a', label)
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener'
  return a
}
function stage(item, key, title) {
  const r = item[key]
  const card = document.createElement('article')
  card.append(
    text('small', title),
    text('strong', r.expected ? r.found + ' / ' + r.expected : r.extracted + ' tokens'),
  )
  if (item.format === 'html') {
    const link = action('', item.assets + '/' + key + '.pdf')
    const image = document.createElement('img')
    image.src = item.assets + '/' + key + '.png'
    image.alt = title + ' first page. Open full PDF'
    link.append(image)
    card.append(link)
    if (r.lastPage) {
      const toggle = text('button', 'Show page ' + r.pages)
      toggle.setAttribute('aria-pressed', 'false')
      toggle.onclick = () => {
        const last = toggle.getAttribute('aria-pressed') !== 'true'
        toggle.setAttribute('aria-pressed', String(last))
        image.src = item.assets + '/' + key + (last ? '-last.png' : '.png')
        image.alt = title + ' page ' + (last ? r.pages : 1) + '. Open full PDF'
        toggle.textContent = 'Show page ' + (last ? 1 : r.pages)
      }
      card.append(toggle)
    }
  }
  card.append(
    text(
      'span',
      r.missingCount + ' missing tokens · ' + r.pages + (r.pages === 1 ? ' page' : ' pages'),
    ),
  )
  return card
}
function notes(item) {
  const r = item.before
  if (!r) return [item.error || 'Export a rendered HTML or PDF copy for inspection.']
  const issues = []
  if (r.amountCheck === false)
    issues.push('The item amounts do not match the total. CSS repair was withheld.')
  if (r.amountCheck === true) issues.push('The listed amounts match the invoice total.')
  if (r.requiredMissing.length)
    issues.push(
      'Missing from the original PDF: ' +
        r.requiredMissing.join(', ') +
        (item.verified ? '. Restored on A4 and Letter.' : '.'),
    )
  else if (r.examples.length) issues.push('Missing tokens include ' + r.examples.join(', ') + '.')
  if (r.missingAlt) issues.push(r.missingAlt + ' image(s) lack an alt attribute.')
  if (r.blocked) issues.push(r.blocked + ' asset request(s) blocked or unavailable.')
  if (r.scripts) issues.push('Scripts were disabled. Export the rendered document for comparison.')
  if (r.horizontalOverflow) issues.push('Screen content extends past the viewport.')
  if (r.blankPages.length) issues.push('Blank pages detected at ' + r.blankPages.join(', ') + '.')
  if (!r.comparable)
    issues.push('Add required text in foldline.json to check the extracted content.')
  if (r.replacementGlyphs)
    issues.push('Replacement characters detected. Check the font and encoding.')
  if (item.canRepair && !item.verified)
    issues.push('This layout is eligible for a print-only repair. Run the repair command below.')
  return issues
}
function choose(item) {
  for (const b of el('documents').children)
    b.setAttribute('aria-pressed', String(b.dataset.id === item.id))
  const view = el('result')
  const header = text('div', '')
  header.className = 'topline'
  header.append(text('small', item.kind + ' / ' + item.format), text('b', item.decision))
  const title = text('h2', item.file.split('/').at(-1))
  view.replaceChildren(header, title)
  const list = text('ul', '')
  for (const note of notes(item)) list.append(text('li', note))
  view.append(list)
  const sheets = text('div', '')
  sheets.className = 'sheets'
  for (const [key, title] of [
    ['before', 'Original'],
    ['after', 'Repair / A4'],
    ['holdout', 'Holdout / Letter'],
  ]) {
    if (item[key]) sheets.append(stage(item, key, title))
  }
  view.append(sheets)
  if (item.patch) view.append(text('h3', 'Tirion proposal'), text('pre', item.patch.css))
  if (item.review) view.append(text('p', item.review.text))
  if (item.gate) view.append(text('p', 'SonarQube on base commit · ' + item.gate.status))
  const links = text('div', '')
  links.className = 'buttons'
  if (item.verified) links.append(action('Download patch ↓', item.assets + '/change.patch'))
  if (item.pr) links.append(action('View draft PR ↗', item.pr))
  if (current.completed)
    links.append(action('Inspection report ↓', '/inspection/' + current.id + '/report.md'))
  view.append(links)
}
function display() {
  current = scans.find((r) => r.id === select.value)
  el('workspace').hidden = !current
  el('empty-state').hidden = !!current
  if (!current) return
  el('commit').textContent =
    current.revision.slice(0, 8) +
    ' / ' +
    current.results.length +
    ' of ' +
    current.planned +
    ' inspected'
  el('documents').replaceChildren()
  el('result').replaceChildren(text('p', 'Waiting for the first result.'))
  for (const item of current.results) {
    const b = text('button', '')
    b.append(
      text('small', item.id + ' · ' + item.kind),
      text('span', item.file),
      text('b', item.decision),
    )
    b.dataset.id = item.id
    b.onclick = () => choose(item)
    el('documents').append(b)
  }
  if (current.results.length) choose(current.results[0])
}
async function load() {
  try {
    const resp = await fetch('/api/repositories')
    scans = await resp.json()
    select.replaceChildren(
      ...scans.map(
        (r) =>
          new Option(
            (r.recorded ? 'Recorded demo · ' : '') +
              new Date(r.started).toLocaleString() +
              ' · ' +
              (r.repair ? 'Repair' : 'Inspect'),
            r.id,
          ),
      ),
    )
    select.disabled = !scans.length
    display()
  } catch {
    el('commit').textContent = 'Cannot read inspections. Refresh to try again.'
  }
}
select.onchange = display
el('refresh').onclick = load
void load()

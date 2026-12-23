import { runFacts, recoverySteps } from './facts.js'
const el = (id) => document.getElementById(id)
async function read(route) {
  const res = await fetch(route)
  if (!res.ok) throw new Error('Evidence unavailable')
  return res.json()
}
async function refresh() {
  try {
    const data = runFacts(await read('/api/runs'))
    if (!data) {
      el('activity').textContent = 'No local shifts'
      el('run').textContent = 'Run npm run demo'
      return
    }
    el('activity').textContent = data.recorded
      ? 'Recorded drill'
      : data.completed
        ? 'Completed shift'
        : 'Shift in progress'
    const interrupted = data.audit && !data.audit.uninterruptedNight
    if (interrupted) el('activity').textContent = 'Shift needs review'
    el('activity').classList.toggle('connected', !interrupted)
    el('run').href = '/desk?run=' + data.id
    el('run').textContent = data.id.split('-')[0] + ' / ' + data.revision.slice(0, 7) + ' ↗'
    el('checks').textContent = data.checked + ' / ' + data.total
    el('lines').textContent = data.recovered.toLocaleString()
    el('reviews').textContent = data.ready
    el('holds').textContent = data.held
  } catch {
    el('activity').classList.remove('connected')
    el('activity').textContent = 'Offline · last reading'
  }
}
function showLine(data) {
  const id = el('row').value
  const item = data.order.find((r) => r.id === id)
  const match = data.after.rows.find((r) => r.id === id)
  el('jump').href = document.body.hasAttribute('data-static')
    ? './sample/after.pdf#page=' + match.page
    : '/desk?run=' + data.proof.id + '&line=' + id
  el('product').textContent = item.name
  el('sku').textContent = id + '  /  ' + item.sku + '  /  Qty ' + item.qty
  el('where').textContent = 'Page ' + match.page + ' · ' + id
  el('outcome').textContent =
    'Holdout ' +
    data.holdout.found +
    ' / ' +
    data.holdout.expected +
    ' · ' +
    (data.holdout.pass ? 'Passed' : 'Failed') +
    '   /   HOLD · Main was scanned at a different revision.'
}
async function example() {
  const data = await read(
    document.body.hasAttribute('data-static') ? './example.json?v=2' : '/api/example',
  )
  const steps = recoverySteps(data.events, data.proof)
  el('row').replaceChildren(
    ...data.before.missing.map(
      (id) => new Option(id + '  /  ' + data.order.find((r) => r.id === id).sku, id),
    ),
  )
  el('row').disabled = false
  el('row').onchange = () => showLine(data)
  el('old').textContent = data.before.found + ' / ' + data.before.expected
  el('new').textContent = data.after.found + ' / ' + data.after.expected
  showLine(data)
  for (const step of steps) {
    const li = document.createElement('li')
    for (const [tag, value] of [
      ['time', step.at.slice(11, 23) + ' UTC'],
      ['strong', step.title],
      ['p', step.detail],
    ]) {
      const node = document.createElement(tag)
      node.textContent = value
      li.append(node)
    }
    el('sequence').append(li)
  }
  el('digests').textContent = ['Original PDF', 'Print patch']
    .map(
      (name, i) =>
        name + ' · SHA-256\nSaved   ' + data.proof.saved[i] + '\nResumed ' + data.proof.after[i],
    )
    .join('\n\n')
}
example().catch(() => {
  el('product').textContent = 'Recorded sample unavailable'
  el('recovery-note').textContent = 'The recovery evidence could not be verified.'
})
if (!document.body.hasAttribute('data-static')) {
  void refresh()
  setInterval(refresh, 15000)
}

document.addEventListener('DOMContentLoaded', () => {
  const runsSelect = document.getElementById('runs')
  const casesSelect = document.getElementById('cases')
  const beforeBtn = document.getElementById('before')
  const afterBtn = document.getElementById('after')
  const prevBtn = document.getElementById('prev')
  const nextBtn = document.getElementById('next')
  const downloadAnchor = document.getElementById('download')
  const pageImg = document.getElementById('page')
  const pageNum = document.getElementById('number')
  const headline = document.getElementById('headline')
  const summary = document.getElementById('summary')
  const missing = document.getElementById('missing')
  const css = document.getElementById('css')
  const gate = document.getElementById('gate')
  const review = document.getElementById('review')
  const duration = document.getElementById('duration')
  const checked = document.getElementById('checked')
  const recovered = document.getElementById('recovered')
  const status = document.getElementById('status')
  const timeline = document.getElementById('timeline')

  let allRuns = []
  let currentRun = null
  let currentCase = null
  let viewingBefore = true

  const fetchData = async () => {
    try {
      const response = await fetch('/api/runs')
      allRuns = await response.json()
      updateRunsList()
    } catch (e) {
      console.error('Fetch error:', e)
    }
  }

  const byId = (id) => document.getElementById(id)
  function renderHandoffs(c) {
    const container = document.querySelector('#handoffs ol')
    if (!container) return
    container.replaceChildren()
    const replay = c?.holdout && c?.after
    const passed = c?.after?.pass && c?.holdout?.pass
    const steps = [
      ['Observe', c?.before && c.before.found + ' / ' + c.before.expected],
      [
        'Diagnose',
        c?.diagnosis?.action || (c?.done && 'Not in run'),
        c?.diagnosis?.action === 'ESCALATE',
      ],
      ['Repair', c?.patch?.source, c?.patch?.source === 'Escalated'],
      ['Verify', replay && (passed ? 'Passed' : 'Failed'), replay && !passed],
      ['Quality', c?.gate?.status, c?.gate?.status !== 'OK'],
      ['Review', c?.done?.decision, c?.done?.decision === 'HOLD'],
    ]
    steps.forEach(([name, value, attention]) => {
      const li = document.createElement('li')
      const label = document.createElement('small')
      label.textContent = name
      const status = document.createElement('strong')
      const state = attention ? 'attention' : 'settled'
      status.textContent = value || 'Pending'
      li.className = value && value !== 'Not in run' ? state : 'pending'
      li.append(label, status)
      container.appendChild(li)
    })
  }

  let target = null
  const line = byId('line'),
    highlight = byId('highlight')
  function prepareTrace(c) {
    renderHandoffs(c)
    gate.textContent = c?.gate?.status || 'Pending'
    byId('diagnostic').hidden = !c?.diagnosis
    byId('why').textContent = c?.diagnosis?.text || ''
    byId('reason').textContent = c?.done?.reasons?.join(' ') || ''
    const missingIds = new Set(c?.before?.missing)
    const rows = (c?.after?.rows || []).filter((row) => missingIds.has(row.id))
    byId('trace').hidden = !rows.length
    populate(line, rows, line.value, (row) => row.id + ' / ' + row.sku + ' / Qty ' + row.qty)
  }
  function positionHighlight() {
    highlight.hidden = !target || viewingBefore || page !== target.page || !pageImg.naturalHeight
    if (highlight.hidden) return
    const [, top, , bottom] = target.bbox
    const scale = 140 / pageImg.naturalHeight
    highlight.style.top = top * scale - 0.55 + '%'
    highlight.style.height = (bottom - top) * scale + 1.1 + '%'
  }
  pageImg.onload = positionHighlight
  byId('locate').onclick = () => {
    target = currentCase.after.rows.find((row) => row.id === line.value)
    if (!target) return
    viewingBefore = false
    page = target.page
    renderImage()
    pageImg.scrollIntoView({ block: 'center' })
  }
  let page = 1
  function populate(select, entries, selected, label) {
    select.replaceChildren(...entries.map((x) => new Option(label(x), x.id)))
    if (entries.some((x) => x.id === selected)) select.value = selected
  }
  function updateRunsList() {
    populate(
      runsSelect,
      allRuns,
      currentRun?.id,
      (r) => r.id.split('-')[0] + ' · ' + new Date(r.started).toLocaleString(),
    )
    selectRun()
  }
  function selectRun() {
    currentRun = allRuns.find((r) => r.id === runsSelect.value)
    if (!currentRun) return
    const r = currentRun
    const metrics = r.metrics
    byId('export').disabled = !r.report
    byId('shift-state').textContent =
      (r.completed ? 'Finished' : 'Started') + ' / ' + r.id + ' / ' + r.revision.slice(0, 8)
    byId('stats').textContent =
      metrics.ready +
      ' ready for review  /  ' +
      metrics.resumes +
      ' resumes  /  ' +
      metrics.errors +
      (metrics.errors === 1 ? ' provider error' : ' provider errors')
    const elapsed = Math.max(
      0,
      Math.floor(
        ((r.completed ? Date.parse(r.completed) : Date.now()) - Date.parse(r.started)) / 1000,
      ),
    )
    duration.textContent =
      Math.floor(elapsed / 3600) +
      'h ' +
      Math.floor((elapsed % 3600) / 60) +
      'm ' +
      (elapsed % 60) +
      's'

    checked.textContent = r.cases.filter((c) => c.done).length + ' / ' + r.queue.length
    recovered.textContent = r.cases.reduce(
      (total, c) => total + (c.done?.verified ? c.before?.missing.length || 0 : 0),
      0,
    )
    populate(
      casesSelect,
      r.cases,
      currentCase?.id,
      (c) => c.id + ' · ' + c.input.count + ' lines · ' + c.input.format,
    )
    timeline.replaceChildren()
    r.events
      .slice(-8)
      .reverse()
      .forEach((e) => {
        const li = document.createElement('li')
        li.textContent = [
          new Date(e.at).toLocaleTimeString(),
          e.caseId,
          e.event,
          e.role,
          e.next?.join(' '),
          e.status,
        ]
          .filter(Boolean)
          .join('   /   ')
        timeline.appendChild(li)
      })
    selectCase()
  }
  function selectCase() {
    currentCase = currentRun.cases.find((c) => c.id === casesSelect.value)
    const c = currentCase
    prepareTrace(c)
    css.textContent = c?.patch?.css || 'No saved patch yet'
    review.textContent = c?.review?.text || 'Waiting for verification.'
    status.textContent = c?.done?.decision || (currentRun.completed ? 'Incomplete' : 'In progress')
    status.classList.toggle('good', c?.done?.decision === 'REVIEW')
    byId('case-label').textContent = c ? c.id + ' / ' + c.input.format : 'Preparing order'
    byId('holdout').textContent = c?.holdout
      ? c.holdout.found +
        ' of ' +
        c.holdout.expected +
        ' lines · ' +
        (c.holdout.pass ? 'Passed' : 'Needs attention')
      : 'Pending'
    for (const [key, stage, file] of [
      ['screen', 'before', 'screen.png'],
      ['order', 'before', 'order.json'],
      ['other', 'holdout', 'print.pdf'],
    ]) {
      if (c?.[stage]) byId(key).href = c.path + '/' + stage + '/' + file
      else byId(key).removeAttribute('href')
    }
    renderImage()
  }
  function renderImage() {
    const c = currentCase
    const stage = viewingBefore ? 'before' : 'after'
    const r = c?.[stage]
    beforeBtn.setAttribute('aria-pressed', String(viewingBefore))
    afterBtn.setAttribute('aria-pressed', String(!viewingBefore))
    afterBtn.disabled = !c?.after
    pageImg.parentElement.hidden = !r
    positionHighlight()
    byId('empty').hidden = Boolean(r)
    page = Math.max(1, Math.min(page, r?.pages || 1))
    prevBtn.disabled = page === 1
    nextBtn.disabled = !r || page >= r.pages
    pageNum.textContent = r ? 'Page ' + page + ' / ' + r.pages : 'Waiting for output'
    const track = byId('track')
    track.replaceChildren()
    if (!r) {
      headline.textContent = 'Waiting for print'
      summary.textContent = 'The rendered evidence will appear here.'
      missing.textContent = ''
      downloadAnchor.removeAttribute('href')
      return
    }
    const base = c.path + '/' + stage
    const url = base + '/page-' + page + '.png'
    if (pageImg.getAttribute('src') !== url) pageImg.src = url
    downloadAnchor.href = base + '/print.pdf'
    headline.textContent = r.pass
      ? 'All ' + r.expected + ' lines accounted for.'
      : r.expected + ' on screen. ' + r.found + ' on paper.'
    summary.textContent = r.pass
      ? 'Line IDs, SKUs and quantities match the original order.'
      : r.missing.length +
        ' missing · ' +
        r.duplicates.length +
        ' duplicated · ' +
        r.wrong.length +
        ' mismatched'
    for (let n = 1; n <= r.expected; n++) {
      const id = 'L' + String(n).padStart(3, '0')
      const bar = document.createElement('i')
      const lost = r.missing.includes(id) || r.wrong.includes(id) || r.duplicates.includes(id)
      bar.classList.toggle('lost', lost)
      bar.title = id + (lost ? ' · check this line' : ' · matched')
      track.appendChild(bar)
    }
    missing.textContent = r.missing.length
      ? 'Missing ' +
        r.missing.slice(0, 6).join(', ') +
        (r.missing.length > 6 ? ' + ' + (r.missing.length - 6) + ' more' : '')
      : 'No missing IDs'
  }
  runsSelect.onchange = () => {
    target = null
    currentCase = null
    page = 1
    viewingBefore = true
    selectRun()
  }
  casesSelect.onchange = () => {
    target = null
    page = 1
    viewingBefore = true
    selectCase()
  }
  beforeBtn.onclick = () => {
    target = null
    page = 1
    viewingBefore = true
    renderImage()
  }
  afterBtn.onclick = () => {
    target = null
    page = 1
    viewingBefore = false
    renderImage()
  }
  prevBtn.onclick = () => {
    page--
    renderImage()
  }
  nextBtn.onclick = () => {
    page++
    renderImage()
  }
  byId('export').onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([currentRun.report], { type: 'text/markdown;charset=utf-8' }),
    )
    link.download = currentRun.id + '.md'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  setInterval(fetchData, 10000)
  void fetchData()
})

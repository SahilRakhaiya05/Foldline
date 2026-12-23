export function runFacts(runs) {
  if (!runs || !Array.isArray(runs) || runs.length === 0) return null
  const live = runs.filter((r) => !r.recorded)
  if (live.length) runs = live
  const nightRuns = runs
    .filter((r) => r.mode === 'night')
    .sort((a, b) => b.started.localeCompare(a.started))
  const run =
    nightRuns.length > 0
      ? nightRuns[0]
      : [...runs].sort((a, b) => b.started.localeCompare(a.started))[0]

  const total = run.queue.length
  const done = run.cases.filter((c) => c.done)
  const checked = done.length
  const verified = done.filter((c) => c.done.verified).length
  const recovered = done.reduce((n, c) => n + (c.done.verified ? c.before.missing.length : 0), 0)
  const held = done.filter((c) => c.done.decision === 'HOLD').length
  const ready = done.filter((c) => c.done.decision === 'REVIEW').length
  const errors = run.metrics.errors || 0

  return {
    id: run.id,
    recorded: !!run.recorded,
    completed: !!run.completed,
    audit: run.audit,
    total,
    checked,
    verified,
    recovered,
    held,
    ready,
    errors,
    gate: run.gate,
    revision: run.revision,
  }
}

export function recoverySteps(events, proof) {
  const steps = []
  const chk = events.find((e) => e.event === 'checkpoint' && e.next && e.next.includes('verify'))
  if (chk)
    steps.push({ title: 'Checkpoint', at: chk.at, detail: 'System state saved for verification' })

  const stop = proof.stop
  if (stop)
    steps.push({
      title: 'Worker stopped',
      at: stop.at,
      detail: `${stop.signal} ended process ${stop.pid}.`,
    })

  const resume = events.find(
    (e) => e.event === 'omega.resume' && e.next && e.next.includes('verify'),
  )
  if (resume)
    steps.push({
      title: 'Omega resumed',
      at: resume.at,
      detail: `Process ${proof.restart.pid} resumed at verification.`,
    })

  const done = events.find((e) => e.event === 'case.done' && e.verified === true)
  if (done)
    steps.push({
      title: 'Verification',
      at: done.at,
      detail: `${done.found} of ${done.expected} lines printed. Decision was ${done.decision}.`,
    })

  if (
    steps.length !== 4 ||
    !steps.every(
      (s, i) =>
        Number.isFinite(Date.parse(s.at)) &&
        (!i || Date.parse(s.at) >= Date.parse(steps[i - 1].at)),
    )
  )
    throw new Error('Invalid recovery sequence')
  return steps
}

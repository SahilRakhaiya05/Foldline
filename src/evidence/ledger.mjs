function checkOrder(event, gate, done, queue) {
  const id = event.caseId
  if (!queue.has(id) || done.has(id)) throw new Error('Unknown or repeated decision ' + id)
  if (!['REVIEW', 'HOLD'].includes(event.decision)) throw new Error('Invalid decision')
  if (
    event.decision === 'REVIEW' &&
    !(gate && event.verified && event.reviewed && event.found === queue.get(id))
  )
    throw new Error('Unsupported REVIEW ' + id)
  done.set(id, event.decision)
}

export function summarize(m, events) {
  const start = events[0],
    end = events.at(-1)
  if (start?.event !== 'run.start' || start.id !== m.id || start.revision !== m.revision)
    throw new Error('Run identity mismatch')
  const queue = new Map(m.queue.map((j) => [j.id, j.count]))
  if (!queue.size || queue.size !== m.queue.length) throw new Error('Invalid queue')
  const gates = new Map(),
    done = new Map()
  let previous = Date.parse(start.at),
    maxGapMs = 0
  for (const e of events) {
    const stamp = Date.parse(e.at)
    if (!Number.isFinite(stamp) || stamp < previous) throw new Error('Invalid event time')
    maxGapMs = Math.max(maxGapMs, stamp - previous)
    previous = stamp
    if (e.event === 'sonar.checked')
      gates.set(e.caseId, e.status === 'OK' && e.revision === m.revision)
    if (e.event === 'case.done') checkOrder(e, gates.get(e.caseId), done, queue)
  }
  const elapsedMs = previous - Date.parse(start.at)
  const count = (name) => events.filter((e) => e.event === name).length
  const resumes = count('run.resume'),
    failed = count('case.failed')
  const complete =
    Boolean(m.completed) &&
    end.event === 'run.end' &&
    count('run.end') === 1 &&
    count('run.start') === 1 &&
    done.size === queue.size &&
    end.planned === queue.size &&
    end.finished === queue.size &&
    m.finished === queue.size &&
    !failed
  const processMs =
    events.every((e) => Number.isFinite(e.elapsedProcessMs)) && !resumes
      ? end.elapsedProcessMs - start.elapsedProcessMs
      : null
  const clockAgreement = processMs !== null && Math.abs(elapsedMs - processMs) < 60000
  const uninterruptedNight =
    clockAgreement &&
    processMs >= 21600000 &&
    complete &&
    m.mode === 'night' &&
    elapsedMs >= 21600000 &&
    !resumes &&
    maxGapMs <= 900000
  const ready = [...done.values()].filter((x) => x === 'REVIEW').length
  return {
    elapsedMs,
    processMs,
    clockAgreement,
    complete,
    uninterruptedNight,
    resumes,
    failed,
    ready,
    held: done.size - ready,
    maxGapMs,
  }
}

export function morningReport(run) {
  const { id, revision, started, completed, events = [], queue = [], cases = [] } = run

  const failed = new Set(events.filter((e) => e.event === 'case.failed').map((e) => e.caseId))
  const gap = events.reduce(
    (max, e, i) => (i ? Math.max(max, Date.parse(e.at) - Date.parse(events[i - 1].at)) : 0),
    0,
  )
  const tirionErrors = events.filter((e) => e.event === 'tirion.error').length
  const repairs = events.filter((e) => e.event === 'repair.previous-verified-style').length

  const reviewCount = cases.filter((c) => c.done?.decision === 'REVIEW').length
  const holdCount = cases.filter((c) => c.done?.decision === 'HOLD').length
  const unresolvedCount = queue.length - reviewCount - holdCount
  const totalVerified = cases.reduce(
    (sum, c) => sum + (c.done?.verified ? c.before?.missing?.length || 0 : 0),
    0,
  )

  let report = `# Foldline morning report / ${id}

**Revision** ${revision}

**Started** ${started}

**Status** ${completed ? `Finished at ${completed}` : 'In progress'}

- **Longest event gap** ${Math.floor(gap / 1000)} seconds
- **Failed cases** ${failed.size}
- **Ready for review** ${reviewCount}
- **Holds** ${holdCount}
- **Unresolved** ${unresolvedCount}
- **Lines recovered** ${totalVerified}
- **Tirion Errors** ${tirionErrors}
- **Prior verified styles reused** ${repairs}

| ID | Paper | Rows | Before | After | Holdout | Patch | Decision |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
`

  queue.forEach((item) => {
    const caseData = cases.find((c) => c.id === item.id) || {}
    const before = caseData.before?.found ?? '-'
    const after = caseData.after?.found ?? '-'
    const holdout = caseData.holdout ? (caseData.holdout.pass ? 'Pass' : 'Fail') : '-'
    const patch = caseData.patch?.source || '-'
    const decision = caseData.done?.decision || (failed.has(item.id) ? 'Failed' : 'Pending')

    report += `| ${item.id} | ${item.format} | ${item.count} | ${before} | ${after} | ${holdout} | ${patch} | ${decision} |\n`
  })

  return report
}

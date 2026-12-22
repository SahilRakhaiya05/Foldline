/** Only evidence can advance an order. A model response cannot override these checks. */
function isClean(result, count) {
  const anomalyKeys = ['missing', 'duplicates', 'wrong', 'unexpected']
  return (
    Number.isInteger(count) &&
    count > 0 &&
    result?.expected === count &&
    result.found === count &&
    result.screenPass === true &&
    result.pass === true &&
    anomalyKeys.every((k) => Array.isArray(result[k]) && result[k].length === 0) &&
    ['orderChanged', 'invisible', 'emptyPages'].every((k) => result[k] === false)
  )
}

export function decide({ before, after, holdout, gate, revision, review, patch, input }) {
  const reasons = []
  if (before?.screenPass !== true || before?.expected !== input?.count)
    reasons.push('The source screen does not match the order.')
  if (!isClean(after, input?.count)) reasons.push('Original order replay failed.')
  if (!isClean(holdout, input?.count + 3)) reasons.push('Independent holdout failed.')
  const verified = reasons.length === 0
  if (gate?.status !== 'OK' || gate?.revision !== revision || !revision)
    reasons.push('No passing SonarQube analysis for this revision.')
  const reviewed = review?.source === 'Tirion' && Boolean(review.text?.trim())
  if (!reviewed) reasons.push('Tirion review missing.')
  if (patch?.source === 'Escalated' || !patch?.css?.trim())
    reasons.push('No approved print repair.')
  return { decision: reasons.length ? 'HOLD' : 'REVIEW', verified, reviewed, reasons }
}

export function canReflow(facts) {
  return (
    !facts.malformed &&
    !facts.invisible &&
    !facts.emptyPages &&
    facts.screenPass &&
    !facts.pass &&
    facts.missing.length > 0 &&
    !facts.wrong.length &&
    !facts.duplicates.length &&
    !facts.unexpected.length &&
    facts.rows.every((row, i) => row.id === 'L' + String(i + 1).padStart(3, '0'))
  )
}

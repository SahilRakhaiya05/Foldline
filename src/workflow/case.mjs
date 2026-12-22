import { canReflow } from '../agents/decision.mjs'
import { readGate } from '../integrations/gate.mjs'
import fs from 'node:fs'
import { join } from 'node:path'
import { ask } from '../integrations/tirion.mjs'
import { cleanCss } from '../agents/stylesheet.mjs'
import { sourceOrder } from '../inspection/orders.mjs'
import { inspect } from '../inspection/engine.mjs'
import { atomic, read, cached } from '../evidence/store.mjs'
import { runCase } from './runtime.mjs'
export async function execute(dir, input, log) {
  const beforeFile = join(dir, 'before.json')
  const afterFile = join(dir, 'after.json')
  const holdoutFile = join(dir, 'holdout.json')
  const patchFile = join(dir, 'patch.json')
  const reviewFile = join(dir, 'review.json')

  const runPrint = (name, file, css, count = input.count) =>
    cached(file, log, name, async () => {
      const result = await inspect(sourceOrder(input, count), css, join(dir, name), input.format)
      log(name + '.measured', compact(result))
      return result
    })
  const observe = async () => compact(await runPrint('before', beforeFile, ''))
  const diagnose = async (prompt) => {
    const file = join(dir, 'diagnosis.json')
    const result = await cached(file, log, 'diagnosis', async () => {
      const facts = read(beforeFile)
      const eligible = canReflow(facts)
      if (!eligible)
        return {
          action: 'ESCALATE',
          text: 'No isolated print omission. Do not guess at order data.',
        }
      const text = await ask(
        prompt +
          ' Every order row is already in the DOM. There is no fetching or data pagination. Chrome prints that same DOM with a 500px tall overflow:auto list. Found refers only to rows in the PDF. Choose REFLOW for a print layout problem or ESCALATE for any data discrepancy. Reply with only one word, REFLOW or ESCALATE. No tools.',
        dir,
        log,
        'diagnose',
      )
      const reflow = /^REFLOW\b/i.test(text.replaceAll('*', '').trim())
      return {
        action: reflow ? 'REFLOW' : 'ESCALATE',
        text: reflow
          ? 'Screen matches. The PDF omits the final ' +
            facts.missing.length +
            ' lines starting at ' +
            facts.missing[0] +
            '. Test the fixed-height container with print styles.'
          : 'Tirion requested manual inspection. No stylesheet applied.',
      }
    })
    log('diagnosis.route', { action: result.action })
    return result.action
  }
  const repair = async (handoff) => {
    const patch = await cached(patchFile, log, 'repair', async () => {
      const evidence = compact(read(beforeFile))
      if (!evidence.screenPass) throw new Error('Screen failed. Print repair withheld.')
      if (read(join(dir, 'diagnosis.json')).action !== 'REFLOW') {
        return { css: '', source: 'Escalated' }
      }
      const prompt =
        handoff +
        ' Respond ONLY with valid @media print CSS. A flex .row sits inside .pick-list {height:500px;overflow-y:auto}. Choose a minimal fix that preserves every row and prevents page splits. Allowed declarations only: height:auto, max-height:none, overflow:visible or overflow-y:visible on .pick-list, break-inside:avoid on .row. No other selectors, comments or markdown.'
      try {
        const css = await requestPatch(prompt, dir, log)
        return { css, source: 'Tirion' }
      } catch (error) {
        const approved = join(dir, '..', 'verified-style.json')
        if (!fs.existsSync(approved)) throw error
        const prior = read(approved)
        log('repair.previous-verified-style', { origin: prior.origin })
        return { css: cleanCss(prior.css), source: 'Prior Tirion patch from ' + prior.origin }
      }
    })
    return patch.css ? cleanCss(patch.css) : 'ESCALATE'
  }
  const verify = async (css) => {
    const patch = read(patchFile)
    const escalate = patch.source === 'Escalated'
    if (escalate && css !== 'ESCALATE') throw new Error('Escalation changed')
    if (!escalate && cleanCss(css) !== patch.css) throw new Error('Patch changed')
    css = patch.css
    const after = await runPrint('after', afterFile, css)
    const holdout = await runPrint('holdout', holdoutFile, css, input.count + 3)
    if (after.pass && holdout.pass && read(patchFile).source === 'Tirion') {
      atomic(join(dir, '..', 'verified-style.json'), { origin: input.id, css })
    }
    return { after: compact(after), holdout: compact(holdout) }
  }
  const quality = async () => {
    const result = await readGate(input.revision)
    atomic(join(dir, 'gate.json'), result)
    const signal = {
      status: result.status,
      revision: result.revision,
      issues: (result.issues || []).map(({ rule, line }) => ({ rule, line })),
    }
    log('sonar.checked', signal)
    return signal
  }
  const review = async (handoff) => {
    const result = await cached(reviewFile, log, 'review', async () => {
      const facts = {
        before: compact(read(beforeFile)),
        after: compact(read(afterFile)),
        holdout: compact(read(holdoutFile)),
        mainGate: read(join(dir, 'gate.json')).status,
      }
      const prompt =
        handoff +
        ' Return one concise sentence for the warehouse engineer about the original printed line count and the new result. Say if the holdout failed. No tools. Never claim merge or approval. Facts ' +
        JSON.stringify(facts)
      try {
        return { text: await ask(prompt, dir, log, 'review'), source: 'Tirion' }
      } catch {
        log('review.unavailable')
        return {
          source: 'Measurements',
          text: 'Tirion unavailable. See the measured counts and review manually.',
        }
      }
    })
    return result.text
  }
  return runCase({ dir, input, diagnose, observe, repair, verify, quality, review, log })
}

const compact = ({ expected, found, missing, pages, pass, screenPass }) => ({
  expected,
  found,
  missingCount: missing.length,
  missing,
  pages,
  pass,
  screenPass,
})
async function requestPatch(prompt, dir, log) {
  let correction = ''
  for (let i = 0; i < 3; i++) {
    const raw = await ask(
      prompt + ' Separate declarations using semicolons. Use valid CSS syntax. ' + correction,
      dir,
      log,
      'repair',
    )
    const sheet = raw
      .split('\n')
      .filter((line) => !line.trim().startsWith('{"expected":'))
      .join('\n')
    try {
      return cleanCss(sheet)
    } catch {
      atomic(join(dir, 'rejected-' + i + '.json'), { raw })
      correction =
        'Previous CSS failed validation. Use the exact selectors and properties requested, including the @media print wrapper.'
      log('patch.rejected', { attempt: i + 1 })
    }
  }
  throw new Error('Three rejected patches')
}

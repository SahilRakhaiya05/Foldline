import { runCase } from '../workflow/runtime.mjs'
import { ask } from '../integrations/tirion.mjs'
import { atomic, read } from '../evidence/store.mjs'
import { join } from 'node:path'
export function canonicalStyle(selector, reply) {
  if (!/^[.#][A-Za-z_][\w-]{0,70}$/.test(selector)) throw new Error('Invalid selector')
  const allowed = ['height:auto', 'max-height:none', 'overflow:visible']
  const tokens = reply.replaceAll(/\s/g, '').split(';').filter(Boolean)
  if (!tokens.length || tokens.some((t) => !allowed.includes(t)))
    throw new Error('Unexpected style declaration')
  const selected = allowed.filter((t) => tokens.includes(t))
  return '@media print { ' + selector + ' { ' + selected.join('; ') + '; } }'
}
export async function runRepair({ dir, input, log, before, verify, quality }) {
  const file = (name) => join(dir, name + '.json')
  return runCase({
    dir,
    input,
    log,
    observe: async () => ({
      missingCount: before.missingCount,
      expected: before.expected,
      found: before.found,
    }),
    diagnose: async (handoff) => {
      const answer = await ask(
        handoff +
          ' All text exists in the DOM. One fixed-height scrolling container clips PDF content. No data discrepancies detected. Return just REFLOW for this layout issue or ESCALATE if uncertain.',
        dir,
        log,
        'diagnose',
      )
      const action = answer.trim() === 'REFLOW' ? 'REFLOW' : 'ESCALATE'
      atomic(file('diagnosis'), { action })
      return action
    },
    repair: async (handoff) => {
      if (read(file('diagnosis')).action !== 'REFLOW') return 'ESCALATE'
      const reply = await ask(
        handoff +
          ' Choose CSS declarations to let a height and max-height constrained scrolling container expand completely on paper. Reply only with declarations, no wrapper or markdown. Allowed: height:auto; max-height:none; overflow:visible;',
        dir,
        log,
        'repair',
      )
      const css = canonicalStyle(input.selector, reply)
      atomic(file('patch'), { css, source: 'Tirion' })
      return css
    },
    verify,
    quality,
    review: async (handoff) => {
      const text = await ask(
        handoff +
          ' Give one sentence comparing the two PDF checks with their expected word counts. No tools, approval or merge claims.',
        dir,
        log,
        'review',
      )
      atomic(file('review'), { text, source: 'Tirion' })
      return text
    },
  })
}

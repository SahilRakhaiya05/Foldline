import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanCss } from '../src/agents/stylesheet.mjs'
import { revision } from '../src/integrations/revision.mjs'
test('links analysis to a real Git revision', () => assert.match(revision(), /^[a-f0-9]{40}$/))
test('candidate is constrained to print styling', () => {
  const css = cleanCss(
    '@media print {.pick-list { height:auto; overflow:visible } .row{ break-inside:avoid }}',
  )
  assert.equal(cleanCss(css), css)
  for (const other of [
    'body{display:none}',
    '@media print {.row{font-size:2px}}',
    '@media print {.row{display:none}}',
    '@media screen {.row{break-inside:avoid}}',
    '@media print { .pick-list {height:4px} }',
  ]) {
    assert.throws(() => cleanCss(other))
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanCss } from '../src/agents/stylesheet.mjs'

test('cleanCss rejects screen overrides after a valid print rule', () => {
  const css = `
    @media print { .pick-list { height:auto; } }
    @media screen { body { color: white; } }
  `
  assert.throws(() => cleanCss(css), /Expected print CSS only/)
})

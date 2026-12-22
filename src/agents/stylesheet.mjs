import postcss from 'postcss'
const allowed = new Map([
  [
    '.pick-list',
    new Set(['height:auto', 'overflow:visible', 'overflow-y:visible', 'max-height:none']),
  ],
  ['.row', new Set(['break-inside:avoid', 'page-break-inside:avoid'])],
])
export function cleanCss(raw) {
  const css = raw
    .trim()
    .replace(/^\x60{3}(css)?\s*/i, '')
    .replace(/\x60{3}$/, '')
    .trim()
  const root = postcss.parse(css)
  const media = root.first
  if (
    root.nodes.length !== 1 ||
    media?.type !== 'atrule' ||
    media.name !== 'media' ||
    media.params !== 'print' ||
    !media.nodes?.length
  )
    throw new Error('Expected print CSS only')
  const rules = media.nodes.map((rule) => {
    if (rule.type !== 'rule' || !allowed.has(rule.selector))
      throw new Error('Unexpected print selector')
    const decls = rule.nodes.map((d) => {
      const key = d.prop + ':' + d.value
      if (d.type !== 'decl' || !allowed.get(rule.selector).has(key))
        throw new Error('Unexpected CSS change')
      return key + ';'
    })
    return rule.selector + ' { ' + decls.join(' ') + ' }'
  })
  return '@media print {\n  ' + rules.join('\n  ') + '\n}'
}

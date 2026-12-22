import { makeOrder } from './engine.mjs'
export function importOrder(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 96)
    throw new Error('Supply 1 to 96 order rows')
  return items.map(({ sku, qty, name }, index) => {
    if (typeof sku !== 'string' || !/^SKU[0-9]{3,5}$/.test(sku))
      throw new Error('Invalid SKU at row ' + (index + 1))
    if (!Number.isInteger(qty) || qty < 1 || qty > 9999)
      throw new Error('Invalid quantity at row ' + (index + 1))
    if (typeof name !== 'string' || !name.trim() || name.length > 95 || /[\r\n]/.test(name))
      throw new Error('Invalid description at row ' + (index + 1))
    return {
      id: 'L' + String(index + 1).padStart(3, '0'),
      sku,
      qty,
      name: name.trim().replaceAll(/\s+/g, ' '),
    }
  })
}
export function sourceOrder(job, count) {
  if (!job.items) return makeOrder(count, job.seed)
  const items = importOrder(job.items)
  if (items.length !== job.count || count < items.length) throw new Error('Order size changed')
  return [...items, ...makeOrder(count, job.seed).slice(items.length)]
}

import fs from 'node:fs'
export function atomic(file, obj) {
  const tmp = `${file}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { flush: true })
  fs.renameSync(tmp, file)
}

export const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
export async function cached(file, log, name, work) {
  if (fs.existsSync(file)) {
    log(name + '.reused')
    return read(file)
  }
  log(name + '.start')
  const value = await work()
  atomic(file, value)
  log(name + '.saved')
  return value
}

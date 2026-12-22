import { readFileSync, existsSync } from 'node:fs'
export function revision() {
  const head = readFileSync('.git/HEAD', 'utf8').trim()
  let sha = head
  if (head === 'ref: refs/heads/main') {
    sha = existsSync('.git/refs/heads/main')
      ? readFileSync('.git/refs/heads/main', 'utf8').trim()
      : readFileSync('.git/packed-refs', 'utf8')
          .split(/\r?\n/)
          .find((line) => line.endsWith(' refs/heads/main'))
          ?.split(' ')[0]
  }
  if (!sha || !/^[a-f0-9]{40}$/.test(sha))
    throw new Error('Use a main branch checkout or a detached commit')
  return sha
}

import { executable } from './tools.mjs'
import { execFileSync } from 'node:child_process'
export function revision() {
  const sha = execFileSync(executable('git'), ['rev-parse', '--verify', 'HEAD'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  }).trim()
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Cannot identify the Git revision')
  return sha
}

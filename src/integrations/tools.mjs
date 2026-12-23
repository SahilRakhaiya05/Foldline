import { existsSync, realpathSync } from 'node:fs'
import { join, isAbsolute, delimiter, normalize } from 'node:path'
import { homedir } from 'node:os'

/** Resolve trusted desktop tools once, independently of any checkout being inspected. */
export function executable(name) {
  if (!['python', 'git', 'tirion', 'gh'].includes(name)) throw new Error('Unknown tool')
  const windows = process.platform === 'win32'
  const override = process.env['FOLDLINE_' + name.toUpperCase()]
  const dirs = windows
    ? [
        'C:/Program Files/Git/cmd',
        'C:/Program Files/GitHub CLI',
        join(homedir(), 'AppData/Local/Programs/tirion'),
        ...['314', '313', '312', '311', '310', '39'].flatMap((v) => [
          'C:/Program Files/Python' + v,
          join(homedir(), 'AppData/Local/Programs/Python' + v),
        ]),
      ]
    : [
        '/usr/bin',
        '/usr/local/bin',
        '/opt/homebrew/bin',
        join(homedir(), '.local/bin'),
        join(homedir(), '.tirion/bin'),
      ]
  const rank = (dir) => {
    const configured = (process.env.PATH || '')
      .split(delimiter)
      .filter(Boolean)
      .map((p) =>
        normalize(p)
          .replace(/[\\/]+$/, '')
          .toLowerCase(),
      )
    const idx = configured.indexOf(normalize(dir).toLowerCase())
    return idx === -1 ? Infinity : idx
  }
  dirs.sort((a, b) => rank(a) - rank(b))
  if (name === 'python' && process.env.VIRTUAL_ENV)
    dirs.unshift(join(process.env.VIRTUAL_ENV, windows ? 'Scripts' : 'bin'))
  const binary = windows ? name + '.exe' : name === 'python' ? 'python3' : name
  const paths = override ? [override] : dirs.map((dir) => join(dir, binary))
  const match = paths.find((path) => isAbsolute(path) && existsSync(path))
  if (!match)
    throw new Error(
      'Configure FOLDLINE_' + name.toUpperCase() + ' with an absolute executable path',
    )
  return name === 'python' ? match : realpathSync(match)
}

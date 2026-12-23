import { executable } from './tools.mjs'
import { promisify } from 'util'
import { execFile } from 'child_process'
const execFileAsync = promisify(execFile)

export async function ask(prompt, dir, log, role) {
  const runner = process.env.TIRION_OFFLINE === '1' && process.env.GITHUB_ACTIONS === 'true'
  const model = process.env.FOLDLINE_TIRION_MODEL
  const args = [
    ...(model ? ['--build-base-model', model] : []),
    '--no-memory-auto-save',
    '--no-subagents',
    '--deny-tool',
    '*',
    '--timeout',
    runner ? '450' : '110',
    '--max-model-requests',
    '1',
    '--prompt',
    prompt,
  ]
  log('tirion.start', { role })
  try {
    const { stdout, stderr } = await execFileAsync(executable('tirion'), args, {
      cwd: dir,
      windowsHide: true,
      timeout: runner ? 480000 : 140000,
    })
    if (!stdout.trim()) throw new Error('empty response')
    log('tirion.complete', { role, model: stderr.match(/gemini-[\w.-]+/)?.[0] })
    return stdout.trim()
  } catch (error) {
    log('tirion.error', { role, code: error.code })
    if (runner)
      console.error(
        'Tirion local inference failed',
        role,
        error.code,
        String(error.stderr ?? '')
          .split('\n')
          .filter((l) => /^(error|tirion:|Error)/i.test(l))
          .map((l) => l.slice(0, 180))
          .slice(-2),
      )
    throw new Error('Tirion ' + role + ' failed (' + error.code + ')', { cause: error })
  }
}

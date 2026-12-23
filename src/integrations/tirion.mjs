import { executable } from './tools.mjs'
import { promisify } from 'util'
import { execFile } from 'child_process'
const execFileAsync = promisify(execFile)

export async function ask(prompt, dir, log, role) {
  const model = process.env.FOLDLINE_TIRION_MODEL
  const args = [
    ...(model ? ['--build-base-model', model] : []),
    '--no-memory-auto-save',
    '--no-subagents',
    '--deny-tool',
    '*',
    '--timeout',
    '110',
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
      timeout: 140000,
    })
    if (!stdout.trim()) throw new Error('empty response')
    log('tirion.complete', { role, model: stderr.match(/gemini-[\w.-]+/)?.[0] })
    return stdout.trim()
  } catch (error) {
    log('tirion.error', { role, code: error.code })
    throw new Error('Tirion ' + role + ' failed (' + error.code + ')', { cause: error })
  }
}

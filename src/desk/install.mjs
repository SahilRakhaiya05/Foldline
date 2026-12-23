import { planRepairs } from './repair-setup.mjs'
import { readFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { executable } from '../integrations/tools.mjs'
import { normalizeRepo } from '../../public/install-url.js'

const run = promisify(execFile)
const filename = '.github/workflows/document-qa.yml'
const help =
  'Check GitHub CLI sign-in, workflow write access and branch rules. For a protected branch use the GitHub editor.'
async function github(path, body, method = 'PUT') {
  const args = ['api', '--hostname', 'github.com']
  if (body) args.push('--method', method, '--input', '-')
  args.push('--', path)
  try {
    const command = run(executable('gh'), args, {
      timeout: 30000,
      windowsHide: true,
      encoding: 'utf8',
      env: { ...process.env, GH_PROMPT_DISABLED: '1' },
    })
    if (body) {
      command.child.stdin.on('error', () => {})
      command.child.stdin.end(JSON.stringify(body))
    }
    const { stdout } = await command
    return stdout.trim() ? JSON.parse(stdout) : null
  } catch (err) {
    if (!body && err.stderr?.includes('HTTP 404')) return null
    throw new Error(help, { cause: err })
  }
}

export async function installWorkflow({ slug, branch, repairs, sonar }, api = github, lookup) {
  const name = normalizeRepo(slug)
  const base = 'repos/' + name
  const repo = await api(base)
  if (
    !repo?.permissions?.push ||
    repo.full_name.toLowerCase() !== name.toLowerCase() ||
    repo.archived
  )
    throw new Error('Choose an active repository you can push to.')
  if (repo.default_branch !== branch)
    throw new Error('Enter the default branch, ' + repo.default_branch + '.')
  const endpoint = base + '/contents/' + filename
  const source = await readFile(filename, 'utf8')
  const previous = await api(endpoint + '?ref=' + encodeURIComponent(repo.default_branch))
  if (previous) {
    if (
      previous.type === 'file' &&
      Buffer.from(previous.content ?? '', 'base64')
        .toString()
        .replaceAll('\r\n', '\n') === source.replaceAll('\r\n', '\n')
    ) {
      if (repairs === true) {
        const enable = await planRepairs(api, base, repo, sonar, lookup)
        await enable()
        return 'Hosted repairs are configured for the next push.'
      }
      return 'Foldline is already installed.'
    }
    throw new Error('A different document-qa.yml exists. Review it manually. No files changed.')
  }
  const enable = repairs === true ? await planRepairs(api, base, repo, sonar, lookup) : null
  const created = await api(endpoint, {
    branch: repo.default_branch,
    message: 'Check printed documents on push with Foldline',
    content: Buffer.from(source).toString('base64'),
  })
  if (!created?.commit?.sha) throw new Error(help)
  if (enable) {
    try {
      await enable()
      await api(
        base + '/actions/workflows/document-qa.yml/dispatches',
        { ref: repo.default_branch },
        'POST',
      )
    } catch (error) {
      throw new Error(
        'Workflow committed. Check the environment, Actions variables and permissions before retrying setup. The next push will recheck your documents.',
        { cause: error },
      )
    }
    return 'Installed with hosted repairs in ' + repo.full_name + '.'
  }
  return 'Installed in ' + repo.full_name + ' at ' + created.commit.sha.slice(0, 7) + '.'
}
export async function setupRequest(req, res, port, install = installWorkflow) {
  const host = '127.0.0.1:' + port
  const reply = (status, message) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ message }))
  }
  if (
    req.method !== 'POST' ||
    req.headers.host !== host ||
    req.headers.origin !== 'http://127.0.0.1:' + port ||
    req.headers['content-type'] !== 'application/json' ||
    req.headers['x-foldline-setup'] !== 'install' ||
    req.headers['sec-fetch-site'] !== 'same-origin'
  )
    return reply(403, 'Use the local setup form.')
  try {
    let raw = ''
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 1024) return reply(413, 'Request too large.')
    }
    return reply(200, await install(JSON.parse(raw)))
  } catch (error) {
    return reply(
      400,
      error instanceof SyntaxError ? 'Invalid installation request.' : error.message,
    )
  }
}

export function normalizeRepo(value) {
  if (typeof value !== 'string') throw new Error('Input must be a string')

  let repoPath = value
    .trim()
    .replace(/\.git\/?$/, '')
    .replace(/\/$/, '')
  const prefix = 'https://github.com/'

  if (repoPath.startsWith(prefix)) {
    repoPath = repoPath.slice(prefix.length)
  }

  if (repoPath.includes('/') && repoPath.split('/').length === 2) {
    const [owner, repo] = repoPath.split('/')
    const ownerRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/
    const repoRegex = /^[a-zA-Z0-9._-]{1,100}$/

    if (!ownerRegex.test(owner) || !repoRegex.test(repo)) {
      throw new Error('Invalid owner or repository format')
    }
    if (repoPath.includes('..') || repo === '.') throw new Error('Invalid repository name')
    return `${owner}/${repo}`
  }

  throw new Error('Invalid repository format: Expected OWNER/REPO or https://github.com/OWNER/REPO')
}

export function editorUrl(slug, branch, yaml) {
  const name = normalizeRepo(slug)
  if (
    branch.includes('..') ||
    !branch
      .split('/')
      .every(
        (part) =>
          /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99}$/.test(part) &&
          !part.endsWith('.') &&
          !part.endsWith('.lock'),
      )
  )
    throw new Error('Enter a valid branch name.')
  if (!yaml?.includes('uses: SahilRakhaiya05/Foldline@'))
    throw new Error('Workflow unavailable. Use the download link.')
  const url = new URL('https://github.com/' + name + '/new/' + branch)
  url.searchParams.set('filename', '.github/workflows/document-qa.yml')
  url.searchParams.set('value', yaml)
  return url.href
}

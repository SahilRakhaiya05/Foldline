export async function readGate(revision, project = 'SahilRakhaiya05_Foldline') {
  if (!project) return { status: 'UNCONFIGURED' }
  if (!/^[a-zA-Z0-9_.:-]{1,200}$/.test(project)) return { status: 'INVALID' }
  const analysis = new URL('https://sonarcloud.io/api/project_analyses/search')
  analysis.searchParams.set('project', project)
  analysis.searchParams.set('ps', '1')
  const gate = new URL('https://sonarcloud.io/api/qualitygates/project_status')
  const issuesUrl = new URL('https://sonarcloud.io/api/issues/search?resolved=false&ps=10')
  issuesUrl.searchParams.set('componentKeys', project)
  const request = { signal: AbortSignal.timeout(12000), redirect: 'error' }
  try {
    const analysisRes = await fetch(analysis, request)
    const { analyses } = await analysisRes.json()
    if (!analyses || analyses.length === 0) return { status: 'UNAVAILABLE' }

    const latest = analyses[0]
    if (!/^[a-z0-9_-]{8,100}$/i.test(latest.key)) return { status: 'UNAVAILABLE' }
    if (latest.revision !== revision) return { status: 'STALE', revision: latest.revision }

    gate.searchParams.set('analysisId', latest.key)
    const [statusRes, issuesRes] = await Promise.all([
      fetch(gate, request),
      fetch(issuesUrl, request),
    ])
    const { projectStatus } = await statusRes.json()
    const { issues } = await issuesRes.json()

    return {
      status: projectStatus.status,
      revision: latest.revision,
      analysisId: latest.key,
      issues: issues.map((i) => ({
        rule: i.rule,
        line: i.textRange?.startLine,
        message: i.message,
      })),
      url: `https://sonarcloud.io/dashboard?id=${encodeURIComponent(project)}`,
    }
  } catch (e) {
    return { status: 'UNAVAILABLE', error: e.message }
  }
}

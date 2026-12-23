export async function readGate(revision, project = 'SahilRakhaiya05_Foldline') {
  if (!project) return { status: 'UNCONFIGURED' }
  const KEY = encodeURIComponent(project)
  const baseUrl = 'https://sonarcloud.io/api'
  const signal = AbortSignal.timeout(12000)

  try {
    const analysisRes = await fetch(`${baseUrl}/project_analyses/search?project=${KEY}&ps=1`, {
      signal,
    })
    const { analyses } = await analysisRes.json()
    if (!analyses || analyses.length === 0) return { status: 'UNAVAILABLE' }

    const latest = analyses[0]
    if (!/^[a-z0-9_-]{8,100}$/i.test(latest.key)) return { status: 'UNAVAILABLE' }
    if (latest.revision !== revision) return { status: 'STALE', revision: latest.revision }

    const [statusRes, issuesRes] = await Promise.all([
      fetch(`${baseUrl}/qualitygates/project_status?analysisId=${encodeURIComponent(latest.key)}`, {
        signal,
      }),
      fetch(`${baseUrl}/issues/search?componentKeys=${KEY}&resolved=false&ps=10`, { signal }),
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
      url: `https://sonarcloud.io/dashboard?id=${KEY}`,
    }
  } catch (e) {
    return { status: 'UNAVAILABLE', error: e.message }
  }
}

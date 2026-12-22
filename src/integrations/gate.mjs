export async function readGate(revision) {
  const KEY = "SahilRakhaiya05_Foldline";
  const baseUrl = "https://sonarcloud.io/api";
  const signal = AbortSignal.timeout(12000);

  try {
    const analysisRes = await fetch(
      `${baseUrl}/project_analyses/search?project=${KEY}&ps=1`,
      { signal }
    );
    const { analyses } = await analysisRes.json();
    if (!analyses || analyses.length === 0) return { status: "UNAVAILABLE" };

    const latest = analyses[0];
    if (latest.revision !== revision) return { status: "STALE", revision: latest.revision };

    const [statusRes, issuesRes] = await Promise.all([
      fetch(`${baseUrl}/qualitygates/project_status?analysisId=${latest.key}`, { signal }),
      fetch(`${baseUrl}/issues/search?componentKeys=${KEY}&resolved=false&ps=10`, { signal })
    ]);

    const { projectStatus } = await statusRes.json();
    const { issues } = await issuesRes.json();

    return {
      status: projectStatus.status,
      revision: latest.revision,
      analysisId: latest.key,
      issues: issues.map(i => ({
        rule: i.rule,
        line: i.textRange?.startLine,
        message: i.message
      })),
      url: `https://sonarcloud.io/dashboard?id=${KEY}`
    };
  } catch (e) {
    return { status: "UNAVAILABLE", error: e.message };
  }
}

import { readGate } from '../integrations/gate.mjs'

// Read every prerequisite before making repository-level changes.
export async function planRepairs(api, base, repo, key, lookup = readGate) {
  if (!repo.permissions.admin || repo.private)
    throw new Error('Hosted setup requires a public repository you administer.')
  if (!/^[a-zA-Z0-9_.:-]{1,200}$/.test(key))
    throw new Error('Enter your SonarQube Cloud project key.')
  const branch = repo.default_branch
  const head = await api(base + '/commits/' + encodeURIComponent(branch))
  if (!head?.sha) throw new Error('Push a commit before setup.')
  const gate = await lookup(head.sha, key)
  if (gate.status !== 'OK' || gate.revision !== head.sha)
    throw new Error(
      'The SonarQube project must pass on your current default branch. Status ' + gate.status + '.',
    )
  const env = base + '/environments/foldline-repair'
  const policies = env + '/deployment-branch-policies'
  const variables = base + '/actions/variables'
  const permissions = base + '/actions/permissions/workflow'
  const [environment, settings, project, repair] = await Promise.all([
    api(env),
    api(permissions),
    api(variables + '/FOLDLINE_SONAR_PROJECT'),
    api(variables + '/FOLDLINE_REPAIR'),
  ])
  if (!settings) throw new Error('GitHub workflow permissions are unavailable.')
  if ((project && project.value !== key) || (repair && repair.value !== 'true'))
    throw new Error('Existing Foldline variables conflict. Review the repository settings.')
  if (environment) {
    const rules = environment.deployment_branch_policy?.custom_branch_policies
      ? await api(policies)
      : null
    const rule = rules?.branch_policies?.[0]
    if (rules?.total_count !== 1 || rule?.name !== branch || rule.type !== 'branch')
      throw new Error(
        'Restrict the existing foldline-repair environment to the default branch first.',
      )
  }
  return async () => {
    if (!environment) {
      await api(env, {
        deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
      })
      await api(policies, { name: branch, type: 'branch' }, 'POST')
    }
    if (!settings.can_approve_pull_request_reviews)
      await api(permissions, {
        default_workflow_permissions: settings.default_workflow_permissions,
        can_approve_pull_request_reviews: true,
      })
    if (!project) await api(variables, { name: 'FOLDLINE_SONAR_PROJECT', value: key }, 'POST')
    if (!repair) await api(variables, { name: 'FOLDLINE_REPAIR', value: 'true' }, 'POST')
  }
}

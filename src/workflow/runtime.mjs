import { buildCrew } from '../agents/crew.mjs'
import { saveCheckpoint, loadCheckpoint } from '../evidence/checkpoint.mjs'
import {
  AgentWorkflowRunner,
  OmegaRuntime,
  ProviderRegistry,
  ToolRegistry,
  agentStep,
  defineWorkflow,
  inputStep,
  outputStep,
  tool,
  toolStep,
} from '@future-agi/omega-core'

export async function runCase({
  dir,
  input,
  diagnose,
  observe,
  repair,
  verify,
  quality,
  review,
  log,
}) {
  const tools = new ToolRegistry()
  const providers = new ProviderRegistry()

  const { diagnoseAgent, repairAgent, reviewAgent } = buildCrew({
    providers,
    diagnose,
    repair,
    review,
  })
  // Register Tools
  tools.register(
    tool({
      name: 'observe',
      description: 'Observe input evidence',
      inputSchema: {},
      execute: () => observe(input),
    }),
  )

  tools.register(
    tool({
      name: 'verify',
      description: 'Verify CSS',
      inputSchema: { css: 'string' },
      execute: ({ css }) => verify(css),
    }),
  )

  tools.register(
    tool({
      name: 'quality',
      description: 'Look up the scanned Git revision, issue rules and SonarQube gate.',
      inputSchema: {},
      execute: quality,
    }),
  )
  // Define Workflow
  const wf = defineWorkflow({
    id: 'foldline',
    name: 'Foldline',
    steps: [
      inputStep(),
      toolStep('observe', 'observe', { arguments: {} }),
      agentStep('diagnose', diagnoseAgent, {
        input: 'Measured baseline {{nodes.observe.content}}',
      }),
      agentStep('repair', repairAgent, {
        input: 'Diagnosis {{nodes.diagnose.content}}. Baseline {{nodes.observe.content}}',
      }),
      toolStep('verify', 'verify', { arguments: { css: '{{nodes.repair.content}}' } }),
      toolStep('quality', 'quality', { arguments: {} }),
      agentStep('review', reviewAgent, {
        input: 'Review {{nodes.verify.content}}. Source gate {{nodes.quality.content}}',
      }),
      outputStep('final', { inputFrom: 'nodes.review.content' }),
    ],
  })

  const runner = new AgentWorkflowRunner({
    runtime: new OmegaRuntime({ tools, providers }),
    agents: [diagnoseAgent, repairAgent, reviewAgent],
    onEvent: (event) => {
      if (event.kind !== 'workflow.checkpointed') return
      const c = event.checkpoint
      if (c.phase === 'failed') {
        log('omega.failed', { step: c.superstep })
        return
      }
      saveCheckpoint(dir, c)
      log('checkpoint', { phase: c.phase, superstep: c.superstep, next: c.nextNodeIds })
    },
    journal: false,
  })
  const checkpoint = loadCheckpoint(dir, input)
  if (checkpoint?.phase === 'finished') {
    log('omega.already-finished')
    return { status: 'succeeded' }
  }
  if (checkpoint) log('omega.resume', { next: checkpoint.nextNodeIds })
  const result = checkpoint
    ? await runner.resume(wf.workflow, { input }, { checkpoint })
    : await runner.run(wf.workflow, { input })
  if (result.status !== 'succeeded') {
    throw new Error(
      'Omega ' +
        result.status +
        ' ' +
        String(result.steps?.at(-1)?.error ?? 'Check the saved checkpoint').slice(0, 400),
    )
  }
  return result
}

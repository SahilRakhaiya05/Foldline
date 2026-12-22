import {writeFileSync,renameSync,existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import { AgentWorkflowRunner, OmegaRuntime, ProviderRegistry, ToolRegistry, agentStep, defineWorkflow, inputStep, outputStep, tool, toolStep } from '@future-agi/omega-core';

export async function runCase({ dir, input, observe, repair, verify, review, log }) {
  const tools = new ToolRegistry();
  const providers = new ProviderRegistry();

  // Register Models
  providers.register({
    id: 'repair-model',
    supports: ['text'],
    generate: async (req) => ({
      content: await repair(req.messages.findLast(m => m.role === 'user').content)
    })
  });

  providers.register({
    id: 'review-model',
    supports: ['text'],
    generate: async (req) => ({
      content: await review(req.messages.findLast(m => m.role === 'user').content)
    })
  });

  // Register Tools
  tools.register(tool({
    name: 'observe',
    description: 'Observe input evidence',
    inputSchema: {},
    execute: () => observe(input)
  }));

  tools.register(tool({
    name: 'verify',
    description: 'Verify CSS',
    inputSchema: { css: 'string' },
    execute: ({ css }) => verify(css)
  }));

  const repairAgent = {
        id: 'repair',
        name: 'Repair Agent',
        model: 'repair-model',
        instructions: 'Repair print CSS from evidence',
        tools: []
      }
  const reviewAgent = {
        id: 'review',
        name: 'Review Agent',
        model: 'review-model',
        instructions: 'Review CSS verification results',
        tools: []
      }
  // Define Workflow
  const wf = defineWorkflow({
    id: 'foldline',
    name: 'Foldline',
    steps: [
      inputStep(),
      toolStep('observe', 'observe', { arguments: {} }),
      agentStep('repair', repairAgent, { input: 'Repair print CSS from evidence {{nodes.observe.content}}' }),
      toolStep('verify', 'verify', { arguments: { css: '{{nodes.repair.content}}' } }),
      agentStep('review', reviewAgent, { input: 'Review {{nodes.verify.content}}' }),
      outputStep('final', { inputFrom: 'nodes.review.content' })
    ]
  });

  const file=join(dir,"checkpoint.json");
  const runner = new AgentWorkflowRunner({
    runtime: new OmegaRuntime({ tools, providers }),
    agents: [repairAgent,reviewAgent],
    onEvent: (event) => {
      if(event.kind !== 'workflow.checkpointed') return
      const c = event.checkpoint
      if(c.phase==='failed') {log('omega.failed',{step:c.superstep}); return}
      writeFileSync(file+'.tmp',JSON.stringify(c), {flush:true})
      renameSync(file+'.tmp',file)
      log('checkpoint',{phase:c.phase,superstep:c.superstep,next:c.nextNodeIds})
    },
    journal:false
  })
  const checkpoint=existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : null
  if(checkpoint) log('omega.resume',{next:checkpoint.nextNodeIds})
  const result=checkpoint ? await runner.resume(wf.workflow,{input},{checkpoint}) : await runner.run(wf.workflow,{input})
  if(result.status!=='succeeded') {
    throw new Error('Omega '+result.status+' '+String(result.steps?.at(-1)?.error ?? 'Check the saved checkpoint').slice(0,400))
  }
  return result
}


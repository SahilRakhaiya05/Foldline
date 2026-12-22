export function buildCrew({ diagnose, repair, review, providers }) {
  const registerProvider = (id, instructions, callback) => {
    providers.register({
      id,
      supports: ['text'],
      generate: async (req) => {
        const lastMessage = req.messages.findLast((m) => m.role === 'user')?.content
        return {
          content: await callback(`Instructions: ${instructions}\nInput: ${lastMessage}`),
        }
      },
    })
  }

  registerProvider(
    'diagnose-prov',
    'You are a diagnostician. Print routes identifying overflow versus quantity/data mismatches from actual measurements.',
    diagnose,
  )
  registerProvider(
    'repair-prov',
    'You are a repair agent. Propose only constrained CSS changes or escalate.',
    repair,
  )
  registerProvider(
    'review-prov',
    'You are a review agent. Write a 2-sentence handover based on independent replay and SonarQube results.',
    review,
  )

  return {
    diagnoseAgent: {
      id: 'diagnose-agent',
      name: 'Diagnostician',
      model: 'diagnose-prov',
      instructions: 'Analyze metrics for overflow vs quantity/data mismatches.',
      tools: [],
    },
    repairAgent: {
      id: 'repair-agent',
      name: 'Repair Agent',
      model: 'repair-prov',
      instructions: 'Propose constrained CSS or escalate.',
      tools: [],
    },
    reviewAgent: {
      id: 'review-agent',
      name: 'Review Agent',
      model: 'review-prov',
      instructions: 'Synthesize replay and SonarQube into a 2-sentence handover.',
      tools: [],
    },
  }
}

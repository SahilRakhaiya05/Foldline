# Foldline contributor guide

Run all commands from the repository root. Use Node 24, Chrome and Python with requirements.txt. Start with npm run doctor. Keep personal Tirion configuration outside this repository.

- Edit the Omega graph in src/workflow/runtime.mjs. Keep agent descriptions and provider bindings in src/agents/crew.mjs. Never grant tools to the CSS proposer.
- Keep screen data unchanged. A failed measurement, changed quantity, malformed document or uncertain gate needs human attention. Review prose never authorizes a change.
- Keep a run on its starting commit. For active night runs, work in a separate clone and wait until the run ends before updating main.
- Test with npm test and npm run format:check. Use npm run crash for real process recovery with the configured provider. Keep interrupted and uninterrupted evidence separate.
- Never commit credentials, provider sessions, private orders, Omega checkpoints or altered run history. Record the exact revision for every published result.

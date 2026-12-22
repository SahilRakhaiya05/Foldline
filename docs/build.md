# Build record

The first implementation used Tirion's file tools. [Initial commit](https://github.com/SahilRakhaiya05/Foldline/commit/39113d6) and [working print engine](https://github.com/SahilRakhaiya05/Foldline/commit/7a242e4) are separate steps. The initial draft needed corrections before it could verify a real PDF.

Selected tool lines from the local Tirion build transcript follow. Session and environment details are omitted.

~~~text
tool: write_file, verify.py
tool: apply_patch, engine.mjs
tool: write_file, verify.py
tool: write_file, test/engine.test.mjs
tool: apply_patch, package.json
tool: apply_patch, engine.mjs
tool: apply_patch, engine.mjs
tool: shell, git add engine.mjs package.json verify.py test/engine.test.mjs && git commit -m "Implement Print QA engine with Playwright and PyMuPDF" && git status --short
~~~

Tirion also generated source in headless mode for the browser engine, PDF comparison, Omega runtime, CLI, provider adapters, dashboard and tests. Codex directed those tasks, integrated and revised the drafts, added safeguards and ran tests. For example, the first journal audit draft looked for a separate REVIEW event. We corrected it to read the decision field on case.done and verified that a missing gate cannot support review.

## Runtime boundaries

~~~mermaid
flowchart LR
  O[Chrome + PyMuPDF] --> D[Tirion diagnosis]
  D --> P[Tirion print CSS or escalation]
  P --> V[Order and holdout replay]
  V --> G[SonarQube Cloud]
  G --> R[Tirion handover]
  R --> H{Evidence checks}
  H -->|All pass| A[Human review]
  H -->|Any missing| B[Hold]
~~~

Omega persists a checkpoint after each completed superstep. The model providers have no file or shell tools during a shift. A proposed stylesheet must pass the print policy before Chrome renders it. Independent measurements and the analyzed source revision determine eligibility for human review.

The original overnight version has two agents. It checks SonarQube before each order. The updated graph adds diagnosis, moves the gate into the workflow and validates checkpoint files before resuming.

## Landing page and offline evidence

Tirion drafted the run metrics and recovery events in [facts.js](../public/facts.js), the recorded sample reader in [example.mjs](../src/evidence/example.mjs) and the independent [PDF recheck](../bin/recheck.mjs). Codex designed the page and illustration, connected the review desk and corrected those drafts. In particular, recovered lines must be summed from missing IDs on verified cases. Counting verified orders would give a different number. The offline check creates a unique temporary directory for each extraction.

The [example tests](../test/example.test.mjs) distinguish local runs from the recorded drill and reject an incomplete recovery timeline. The [browser check](../test/ui-check.mjs) follows the selected ID from the home page into a magnified print row.

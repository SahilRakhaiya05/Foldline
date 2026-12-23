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

## Real repositories

Tirion generated the first drafts of [file discovery](../src/repo/discover.mjs), [document measurements](../src/repo/measure.py), [Office extraction](../src/repo/office.py) and [repair callbacks](../src/repo/agents.mjs). Codex integrated the browser, CLI, review policy and web desk and corrected those drafts. For example, the initial comparator counted characters and only enforced required anchors. It now checks Unicode token multiplicity and missing anchors separately.

[This recorded run](../evidence/repo-1798040706103/events.jsonl) shows three distinct headless Tirion calls inside Omega on a clean checkout. The first repair run produced valid printouts while SonarQube reported an error. That result stayed on hold. A later run on the corrected revision obtained an OK analysis before preparing [the public draft](https://github.com/SahilRakhaiya05/Foldline/pull/1).

For an external compatibility check, the scanner also read [Sparksuite's invoice](https://github.com/sparksuite/simple-html-invoice-template/blob/7d74fe34c862b7712f1a23a3f12147a4a8bd53e1/invoice.html). It matched 50 of 50 normalized screen tokens but recorded an unavailable remote asset and one missing image alt attribute. The outcome was CHECK LAYOUT. No files were edited or published to that project.

## GitHub integration

Tirion generated the first installer and report drafts using Gemini Flash Lite. Review added directory checks, idempotent installation, an explicit list of public fields and tests for unusual filenames. GitHub Actions ran the read-only check on a real push. The local worker exercised the Omega repair graph against the default branch. See the [measured example](github.md#what-actually-ran).

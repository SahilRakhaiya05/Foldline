# Foldline engineering notes

[Overview](../README.md) · [Source history](build.md) · [Recorded evidence](../evidence/crash-1797962768507)

## Why the screen can pass

The dispatch template in [engine.mjs](../src/inspection/engine.mjs) gives its list a fixed height and scrollable overflow. On screen the DOM contains all the items. During printing Chrome lays out the same document on discrete sheets. A scrollable list that retains its height can clip the tail. Checking DOM length would miss this regression.

The sample has a deliberately constrained layout. The test never trims order rows to manufacture a missing count. Chrome determines what prints. Font metrics and browser versions can change the first omitted row.

![Foldline pipeline](architecture.svg)

## Workflow contracts

The [scheduler](../bin/shift.mjs) creates a manifest before beginning a job. A case identifies its order, count, seed, paper and Git commit. An imported job also stores normalized item data. The [runtime](../src/workflow/runtime.mjs) registers tools and model providers with Omega. Its graph has an input, six work steps and an output.

| Stage | Reads | Produces | Failure behavior |
|---|---|---|---|
| Observe | Order and paper format | Screen image, PDF, per-page PNGs and baseline comparison | A bad screen match prevents a CSS proposal |
| Diagnose | Ordered IDs, anomaly flags and measurements | REFLOW or ESCALATE | Ineligible shapes skip the model and escalate. An unavailable model can fail the case |
| Repair | Diagnosis and baseline | Canonical CSS and origin or an empty escalation | Reject out-of-policy styles. On request failure a previously verified style from this run may be replayed |
| Verify | Saved patch and graph handoff | Fresh output and an order with three extra rows | A changed handoff stops execution. A failed replay blocks review eligibility |
| Quality | Starting Git revision | Analysis ID, status, issue rules when available | STALE, UNAVAILABLE and non-OK gates prevent REVIEW |
| Review | Measurements and gate | Tirion text or measurement fallback | Missing model review forces HOLD |

The [Tirion adapter](../src/integrations/tirion.mjs) runs a headless CLI process with tool use denied, subagents disabled, automatic memory saves disabled and a single model request per invocation. Each invocation has a CLI timeout and a longer process timeout. Syntax rejection can trigger up to three total CSS attempts. A previous stylesheet is still parsed again and tested against the new order and its holdout.

### CSS authority

The [parser](../src/agents/stylesheet.mjs) accepts a single print media block. It rebuilds declarations using the following selector-specific pairs. The model cannot edit the verifier through this interface.

| Selector | Permitted pairs |
|---|---|
| .pick-list | height auto, max-height none, overflow visible, overflow-y visible |
| .row | break-inside avoid, page-break-inside avoid |

Inspect the [actual proposed stylesheet](../evidence/crash-1797962768507/C001/patch.json). Save stylesheet exports a candidate for manual review. Foldline never changes a production file.

## Measurement and the decision boundary

1. Playwright checks ID, SKU, quantity and description against the expected DOM rows. It scrolls the list and saves a screenshot.
2. Chrome produces PDF bytes. [verify.py](../src/inspection/verify.py) groups extracted words by vertical position, identifies row tokens, and saves page images at 1.4× scale. It compares IDs in order and checks each recognized SKU and quantity.
3. Missing, unexpected, duplicate or changed rows, malformed recognized lines, empty pages or low-contrast tokens can invalidate the result. The desk scales the saved PDF bounding box into the displayed page, then crops the actual page image for the magnifier.
4. The original order and the original plus three extra rows must both pass. The longer order tests pagination beyond the repair target. It shares the original rows and template.
5. [Decision code](../src/agents/decision.mjs) evaluates measurements separately from model prose. After the graph finishes, only a complete, verified repair with review text, acceptable patch and an exact passing gate advances to REVIEW. All other completed cases go to HOLD. A thrown error may instead leave a case incomplete.

~~~mermaid
flowchart TD
  A[Graph returned] --> B{Screen and both replays pass?}
  B -->|No| H[HOLD]
  B -->|Yes| C{Print patch and Tirion review present?}
  C -->|No| H
  C -->|Yes| D{Git revision matches and gate is OK?}
  D -->|No| H
  D -->|Yes| R[REVIEW by an engineer]
  E[Workflow error] --> F[Record failure or resume interrupted work]
~~~

SonarQube Cloud is queried through the [project adapter](../src/integrations/gate.mjs). The latest analysis revision must equal the checkout commit. A passing gate says nothing about uncommitted edits. Use a clean checkout for a run and keep main fixed until it finishes. The adapter is bound to this repository's project key. Forks need their own project and corresponding links.

## Crash boundary

This sequence describes [the recorded drill](../evidence/crash-1797962768507/recovery.json). Times are UTC on 22 December 2026. The harness kills only its own worker.

~~~mermaid
sequenceDiagram
  participant H as Crash harness
  participant A as Worker 45204
  participant D as Local evidence
  participant B as Worker 34576
  H->>A: Start sample C001
  A->>D: Save baseline and proposed CSS
  A->>D: 18:06:43.551 checkpoint with verify next
  H-xA: 18:06:43.582 SIGKILL recorded
  H->>D: Hash original PDF and patch
  H->>B: Resume the same run ID
  B->>D: Read saved state and compare inputs
  B->>B: 18:06:49.296 Omega resumes verification
  B->>D: Save 25 of 25 and 28 of 28
  B->>D: 18:07:15.219 HOLD on stale gate
  H->>D: Compare both digests and count repeated work
~~~

The [checkpoint module](../src/evidence/checkpoint.mjs) writes a flushed temporary file and renames it into place. Each saved checkpoint contains the Omega state and SHA-256 digests for existing tracked inputs, reports, source orders, PDFs, patch, gate and review files. Resume compares the input object and validates those digests. The harness independently checks that the original PDF and CSS file remained identical across restart and that repair did not run again.

These are local consistency checks. An unsigned journal cannot authenticate its author. Abrupt power loss, concurrent filesystem edits and a crash between an external model call and its saved result can still require manual intervention. Never resume an untrusted checkpoint.

## Disk layout and reproducibility

~~~text
runs/<run-id>/
  manifest.json           revision, schedule, completion counters
  events.jsonl            chronological UTC event stream
  runner.pid              active worker lock
  recovery.json           only when the crash harness succeeds
  verified-style.json     last eligible style for fallback
  C001/
    input.json            order definition
    checkpoint.json       local Omega state and evidence digests
    before/ after/ holdout/
      order.json  screen.png  print.pdf  page-*.png
    before.json  after.json  holdout.json
    diagnosis.json  patch.json  gate.json  review.json  done.json
~~~

Only the selected sample files in **evidence** ship with the project. The local server binds to loopback and serves the desk, run summaries, the example and an explicit [asset catalog](../src/desk/assets.mjs). The home page refreshes counts every 15 seconds. The desk refreshes every 10 seconds. FOLDLINE_PORT changes the port and FOLDLINE_RUNS changes the directory read by the server. The worker always writes to runs under its current repository.

The [ledger](../src/evidence/ledger.mjs) checks event order, unique decisions, the latest gate observed per case and matching completion counts. Its overnight flag additionally requires night mode, at least six elapsed hours, no resume, no case failure and no event gap longer than 15 minutes. New shifts also log process elapsed time on each event. The audit requires at least six hours on both clocks and less than one minute of disagreement across the run. Earlier logs without this second clock do not receive the continuity flag. The gap limit is a local diagnostic. A machine can sleep, a provider can time out, or a network check can fail. Report those outcomes without rewriting the original journal.

## Known limits

- PDF word grouping assumes this template, left-to-right IDs and numeric quantities. Wrapped descriptions, unusual fonts and overlapping text deserve visual review. Contrast sampling is a heuristic.
- An early diagnosis treated five example IDs as the entire missing list. The recorded diagnosis is preserved with a correction in the desk. The current agent receives all missing IDs and the interface derives counts from measurements.
- A verified replay and an approved release are different events. In the recorded example all 25 rows returned, yet the revision mismatch prevented review eligibility.
- The included drill tests process death at one boundary. It cannot establish six hours of unattended operation or guarantee exactly-once behavior at every boundary.

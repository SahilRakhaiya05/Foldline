# Foldline

**25 lines on screen. 11 on paper.** Foldline follows a dispatch list from the browser to the printed PDF, proposes a print-only change with Tirion, then checks every line again in a fresh Chrome instance.

[SonarQube Cloud](https://sonarcloud.io/project/overview?id=SahilRakhaiya05_Foldline) · [Night Shift](https://www.wemakedevs.org/hackathons/nightshift) · [Omega workflow](src/workflow/runtime.mjs) · [Tirion integration](src/integrations/tirion.mjs)

This repository includes a small dispatch application and deterministic sample orders. Its scrollable screen layout has a fixed height. The baseline uses that same layout for printing. Chrome decides which rows reach the page. No records are removed from the PDF by the test. Actual counts vary with browser and fonts.

[Build transcript and architecture](docs/build.md)

## Run locally

Use a Git checkout with Git on PATH, Node 24, Chrome, Python 3.9 or later, and a configured [Tirion CLI](https://www.tirioncode.com/docs/automation/). Python must be available as python. The configured model may incur usage charges. The default full shift plans 114 model calls plus bounded repair retries.

~~~sh
npm ci
python -m pip install -r requirements.txt
npm run doctor
npm test
npm run demo
npm start
~~~

A feature branch will show STALE until the same revision is analyzed on main. Keep the gate unchanged.

Open [the proof desk](http://127.0.0.1:48125). Choose an order, switch between Original and Repaired and choose a missing ID. Locate in repair jumps to the precise highlighted row in the new PDF. Download the PDF and compare it with the source JSON. Inspect the independent replay and main-branch gate before reviewing a change. No merge or release is automated.

Use **Download report** for a Markdown handover with the full queue, decisions, recovered line count, provider errors and fallback usage. The server reads runs from the local runs folder, or from FOLDLINE_RUNS when provided. FOLDLINE_PORT overrides the default port.

### Try another dispatch list

Run npm run order -- examples/dispatch.json Letter or replace Letter with A4. Supply an array of 1 to 96 sample items with sku (SKU followed by 3 to 5 digits), qty (1 to 9999) and name (up to 95 characters). Foldline assigns sequential line IDs. The holdout appends three generated rows. A list that prints correctly needs no patch and goes to manual inspection. Use fictional items only. The input is saved locally, and a configured model provider receives workflow measurements.

## What the agents do

1. **Observe** — An Omega tool drives Playwright, checks DOM values against the input, prints the same document and saves the screenshot, order and PDF. The Python verifier reads line IDs, SKUs and quantities, checks sequence and duplicates, and samples token contrast from rendered pages.
2. **Diagnose** — The diagnostician uses Tirion to decide whether the missing tail looks like a print overflow. Unexpected IDs, duplicates or changed quantities go directly to escalation.
3. **Repair** — The Omega repair agent calls Tirion headlessly through a model provider. It receives measured evidence and a restricted CSS task. A PostCSS allowlist confines edits to printing rules for the scroll container and rows. The proposal is saved separately. If Tirion fails, a previous patch from the same shift can be reused only after that patch passed both checks. Its origin is logged.
4. **Replay** — A second tool reprints the same order and a holdout with three extra rows. Both must pass. A different order or invisible text can fail even if the number of rows is right.
5. **Quality** — Omega checks the SonarQube Cloud analysis ID, scanned revision, gate and open issue rules before review.
6. **Review** — A third Omega agent calls Tirion to summarize the measurements. Its prose cannot change a result. A failed or unavailable review, a failed replay, or a missing, stale or failing main gate puts the case on hold. The gate covers the scanned Git revision. An individual proposed stylesheet still needs human review.

## Recovery and overnight operation

~~~sh
npm run crash
npm run night
~~~

Run these independently. The crash test kills a real child process after Omega saves the repair checkpoint. A new process resumes at verification. The harness compares the PDF and patch digests and checks that it did not invoke the repair again. It saves recovery.json. To resume a separate interrupted job, use node bin/shift.mjs resume RUN_ID on the same revision. An interrupted run is distinct from the uninterrupted overnight evidence.

The overnight queue covers 38 distinct orders across A4 and Letter, at ten-minute intervals spanning six hours and ten minutes. The workflow processes a new order at each scheduled time. It logs waits, measured results, provider failures and checkpoints. Keep the machine awake, online and powered. Leave the worker unattended. A completed schedule alone does not guarantee every order passed.

The local runs directory contains the manifest, UTC events.jsonl, per-case inputs, saved Omega state, CSS changes, PDFs, page images, review and decisions. Only selected, reviewed evidence should be published. No customer data or credentials belong here.

### Recorded recovery

[Crash record](evidence/crash-1797962768507/recovery.json) · [Journal](evidence/crash-1797962768507/events.jsonl) · [Decision](evidence/crash-1797962768507/C001/done.json)

On commit 35a34be the test killed process 45204. Process 34576 resumed at verification, and the SHA-256 digests for the original PDF and patch stayed identical. The replay and holdout passed. The decision remained HOLD because SonarQube was tracking a different revision. This drill is separate from the unattended run. A diagnostic draft on this commit mistook a five-ID sample for the entire missing list. The current implementation uses the full list and derives counts from measurements.

Run npm run audit -- evidence/crash-1797962768507 to inspect this record.

## Inspect a run

Use npm run audit -- RUN_ID to check the journal and compare verified order files with the deterministic inputs. The audit prints the number of local order pairs it could check. It considers a night uninterrupted only when the full queue finishes, the event span reaches six hours, no resume occurs, and no gap exceeds 15 minutes. That gap limit is a Foldline check. A journal alone cannot independently prove who operated a machine.

The current checkpoint includes SHA-256 digests of completed reports, inputs, PDFs and patches. Resume checks those files for accidental changes. The local checkpoint is unsigned. Never load a checkpoint from someone else.

| Directory | Responsibility |
|---|---|
| [bin](bin) | Start, resume, diagnose, crash-test and audit a shift |
| [agents](src/agents) | Omega roles, stylesheet policy and review decisions |
| [workflow](src/workflow) | Work graph and per-order operations |
| [inspection](src/inspection) | Chrome dispatch template and PDF verifier |
| [integrations](src/integrations) | Tirion, Git revision and SonarQube Cloud |
| [evidence](src/evidence) | Atomic writes, checkpoint integrity and audit |
| [public](public) | Read-only proof desk served on loopback |

## Limitations and credits

Foldline checks this dispatch template and the three structured fields. Text extraction and contrast checks cannot establish whether every glyph or description is readable on physical hardware. It does not run third-party templates. Tirion is the main coding tool for the application, verifier, agent workflow, provider adapters, dashboard and supporting modules. Codex helped with research, prompts, code integration, corrections, interface design, testing and operating the run. The workflow follows [Omega recipe 39](https://github.com/future-agi/omega/tree/main/examples/cookbook/39-crash-safe-workflow). The local Sonar scanner is installed as a project dependency. This repository uses SonarQube Cloud automatic analysis on GitHub pushes.

MIT license. PyMuPDF is a separately licensed dependency.

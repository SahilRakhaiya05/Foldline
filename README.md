# Foldline

[![Document checks](https://github.com/SahilRakhaiya05/Foldline/actions/workflows/document-qa.yml/badge.svg?branch=main)](https://github.com/SahilRakhaiya05/Foldline/actions/workflows/document-qa.yml) · [Install on GitHub](docs/github.md) · [View an actual scan](https://github.com/SahilRakhaiya05/Foldline/actions/runs/51376677639)

**An invoice can show the right total while leaving 17 of 24 items off the printout.** Foldline found that failure in its storefront example, proposed a print-only repair with Tirion, and used Omega to verify the change on A4 and Letter. See [the draft PR and its three PDFs](https://github.com/SahilRakhaiya05/Foldline/pull/1).

[Inspect a real repository](docs/repositories.md) · [Recorded repair](evidence/repo-1798040706103/report.json) · [Overnight run and limitations](evidence/night-20261222174108715/README.md)

[Recorded journal](evidence/crash-1797962768507/events.jsonl) · [System design](docs/architecture.md) · [Tirion build record](docs/build.md) · [SonarQube Cloud](https://sonarcloud.io/project/overview?id=SahilRakhaiya05_Foldline) · [MIT](LICENSE)

![Foldline landing page with the recorded drill selected](docs/overview.png)

## Check your own repository on every push

From a Foldline checkout, run **npm run integrate -- ../shop**. Replace shop with a new or existing Git repository. Review the generated file in shop, then commit and push it there.

~~~sh
cd ../shop
git add .github/workflows/document-qa.yml
git commit -m "Check printed documents on push"
git push
~~~

Open **Actions → Foldline** for the summary and downloadable proof. Branch checks run without model credentials. For example, when a change clips the [storefront invoice](examples/storefront/invoice.html), the [first hosted report](https://github.com/SahilRakhaiya05/Foldline/actions/runs/51376677639) shows 118 missing tokens and a missing required phrase. A local repair replay recovered all 188 expected tokens on A4 and Letter and found the existing draft for the same file.

| What you want | Setup |
| --- | --- |
| Check tracked documents on push | [Install the pinned workflow](docs/github.md#install-in-an-existing-repository) |
| See the failure in a new project | [Copy the invoice and three expectations](docs/github.md#try-a-new-project-with-a-known-failure) |
| Fail a check on missing content | Set the Actions variable **FOLDLINE_STRICT** to **true** |
| Open verified draft PRs automatically | [Choose the local worker or a protected GitHub environment](docs/github.md#choose-one-repair-worker) |

GitHub-hosted repairs run on fresh Ubuntu runners even while your PC is off. The default hosted provider runs Qwen3 through llama.cpp on the runner with no personal model key. Publishing requires a matching, passing SonarQube Cloud analysis. Omega coordinates diagnosis, a restricted print-only CSS change, two independent paper sizes and a review. Only the default branch can trigger automatic publishing. Nothing merges automatically. The [GitHub guide](docs/github.md) covers permissions, privacy, troubleshooting and the complete workflow diagram.

## Get started in a minute

Use Git and Node 24. This opens the included examples without a provider, model charges or a new overnight job.

~~~sh
git clone https://github.com/SahilRakhaiya05/Foldline.git
cd Foldline
npm ci
npm start
~~~

Open [Repositories](http://127.0.0.1:48125/repositories) to inspect the recorded invoice. Select **Show page 2** to see FL-1024. The original contains 70 of 188 expected text tokens. The two repaired outputs contain all 188. Page headers may repeat, so these counts measure expected content recovered, not total words printed.

![Repository inspection with A4 and Letter evidence](docs/repository-desk.png)

### Inspect another checkout

With Google Chrome and Python including PyMuPDF installed, open a second terminal in Foldline. Use a trusted local Git checkout. Run the first two commands without a model. Refresh the repository desk afterward.

~~~sh
python -m pip install -r requirements.txt
npm run inspect -- ../shop --list
npm run inspect -- ../shop
~~~

For a reproducible repair use the fictional example in this checkout and a configured Tirion provider.

~~~sh
npm run inspect -- . --file examples/storefront/invoice.html --repair --sonar SahilRakhaiya05_Foldline
~~~

Only supported static HTML overflow gets an automatic source patch. PDF, Office and text checks can use required phrases. Dynamic templates need an export. The [full guide](docs/repositories.md) includes the file matrix, installation settings, failure cases and the explicit draft PR command. The CLI writes candidates under repository-runs and leaves the target checkout unchanged.

## Dispatch drill

A fixed-height list worked on screen. In the recorded drill Chrome printed the first 11 of 25 rows. The printout omitted 14 order lines, including two units of SKU025. After repair, line L025 appears on page two. The independent replay added three more rows to check that the fix still worked past the original page boundary.

| Evidence | Original | Repaired | Extended order |
|---|---:|---:|---:|
| Rows printed | 11 / 25 | 25 / 25 | 28 / 28 |
| Missing IDs | L012–L025 | None | None |
| Actual PDF | [Open original](evidence/crash-1797962768507/C001/before/print.pdf) | [Open repair](evidence/crash-1797962768507/C001/after/print.pdf) | [Open holdout](evidence/crash-1797962768507/C001/holdout/print.pdf) |

**The recorded decision was HOLD.** The document checks passed. SonarQube had analyzed a different commit, so the [decision](evidence/crash-1797962768507/C001/done.json) withheld the change. The [gate result](evidence/crash-1797962768507/C001/gate.json) and [tested commit](https://github.com/SahilRakhaiya05/Foldline/commit/35a34bef8fcf244b906099b49c6e54a9f976518b) explain why. Foldline never merges or dispatches an order.

### Follow a missing dispatch row

Open [the landing page](http://127.0.0.1:48125/), choose L025 in the example and follow **Locate this row in the PDF**. The [proof desk](http://127.0.0.1:48125/desk?run=crash-1797962768507&line=L025) shows the exact row crop, original PDF, proposed CSS and decision. Download the report for the full queue. A recorded drill is labelled separately from a local shift.

![Line L025 highlighted in the actual print and enlarged below it, next to the hold decision](docs/trace.png)

### Recheck the PDFs offline

Install Python 3.10 or later as **python** on PATH. Use a virtual environment if desired. After installing the pinned dependency, these checks need no network access.

~~~sh
python -m pip install -r requirements.txt
npm run recheck
npm run audit -- evidence/crash-1797962768507
~~~

The [recheck command](bin/recheck.mjs) extracts the saved PDFs in fresh temporary folders. It compares counts, missing IDs, pass flags, page numbers and ordered line tuples with the saved measurements. The [audit command](bin/audit.mjs) checks the timeline, decision evidence and available source orders. A successful drill includes a resume. It cannot qualify as an uninterrupted shift.

## How it works

![Six Omega stages, separate Tirion agents, deterministic checks and a human review boundary](docs/architecture.svg)

| Component | Responsibility |
|---|---|
| [Omega graph](src/workflow/runtime.mjs) | Runs three tools and three agent steps. Saves checkpoints between completed steps. |
| [Tirion providers](src/agents/crew.mjs) | Diagnose a missing tail, propose print CSS and summarize the replay. Runtime agents have no editing tools. |
| [Print policy](src/agents/stylesheet.mjs) | Parses the candidate with PostCSS and reconstructs it from allowed declarations. |
| [Chrome](src/inspection/engine.mjs) and [PyMuPDF](src/inspection/verify.py) | Compare the screen with the order, print the same DOM, measure PDF rows and sample contrast. |
| [SonarQube adapter](src/integrations/gate.mjs) | Compares the latest analyzed revision with the run commit and fetches its quality gate by analysis ID. |
| [Decision policy](src/agents/decision.mjs) | Requires clean replays, an eligible stylesheet, a Tirion review and a matching passing gate for REVIEW. |

Read the [technical design](docs/architecture.md) for failure paths, checkpoint boundaries, input contracts and the difference between a successful replay and a releasable change.

## Run a new inspection

Install Google Chrome, Git, Node 24, Python and the [Tirion CLI](https://www.tirioncode.com/docs/automation/). Configure a provider in Tirion. Check **tirion auth status** locally. The provider may charge for model calls. The npm lockfile pins Omega and Playwright. No model key belongs in this repository.

~~~sh
npm run doctor
npm test
npm run demo
npm run order -- examples/dispatch.json Letter
~~~

Start the desk in a separate terminal with **npm start**. The doctor reports dependency availability and the analyzed revision. A feature branch may show STALE until the matching revision is analyzed on main. This project uses SonarQube Cloud automatic analysis. The local scanner is also installed. A gate on the repository covers its scanned source, not an uncommitted stylesheet.

The order command accepts A4 or Letter. Use [the sample JSON](examples/dispatch.json) with 1–96 fictional rows. Each needs a SKU followed by 3–5 digits, an integer quantity from 1 to 9999 and a description up to 95 characters. Foldline assigns sequential line IDs. Inputs and rendered artifacts stay on the local filesystem. Tirion receives workflow measurements. Keep private data out of the demo.

## Recovery and the long shift

Run each scenario independently.

| Command | Purpose |
|---|---|
| npm run crash | Kill a real child after the repair checkpoint, resume at verify and compare the original PDF and patch digests. |
| npm run night | Process 38 scheduled orders on alternating A4 and Letter paper. The first and final start times are 6 hours 10 minutes apart. |
| node bin/shift.mjs resume RUN_ID | Continue an interrupted run from the same checkout and revision. |
| npm run audit -- RUN_ID | Evaluate completion, gaps, resume events and locally available evidence. |
| npm run test:ui | With the server running, test line tracing, page navigation and PDF downloads at phone and desktop widths. |
| npm run format:check | Check formatting for application code and tests. |

The current graph normally requests three Tirion responses per repairable order, with up to three CSS attempts in total. Keep the machine powered and online. The scheduler waits between distinct orders and records each wait. No simulated clock is used.

The overnight worker launched on [c272bb0](https://github.com/SahilRakhaiya05/Foldline/commit/c272bb07cbbaa99a966cd024773f1130641cb304) used the earlier two-agent graph. This branch adds diagnosis and an explicit quality tool. The included [crash record](evidence/crash-1797962768507/recovery.json) documents a separate three-agent drill. The [overnight report](evidence/night-20261222174108715/README.md) records 36 decisions and two timeouts. Its longest gap was 8 hours 54 minutes. The run does not establish six consecutive hours of unattended work.

## Scope and credits

The structured dispatch workflow tests one included template. Repository mode looks for printable documents across Git checkouts. The checker validates line IDs, SKUs and quantities, and samples contrast. It cannot certify every description, a physical printer or an arbitrary customer application. Orders without a supported print defect are escalated. A model response cannot authorize release.

Tirion was the main coding tool. Codex assisted research, prompting, integration, interface design, corrections, verification and run operation. See [the build record](docs/build.md) and [Omega's crash-safe workflow example](https://github.com/future-agi/omega/tree/main/examples/cookbook/39-crash-safe-workflow). Built for [Night Shift](https://www.wemakedevs.org/hackathons/nightshift).

Project code is MIT licensed. Dependencies retain their own licenses, including PyMuPDF. Manrope, Instrument Serif and IBM Plex Mono are served locally with [their licenses](public/fonts).

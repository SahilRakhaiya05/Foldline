# Foldline

**Catch the rows that disappear when a document goes to print.** Foldline runs on GitHub Actions, compares the screen with a PDF, and opens a draft pull request for a verified print-only fix.

[**Compare the PDFs**](https://sahilrakhaiya05.github.io/Foldline/#proof) · [**Install Foldline**](https://sahilrakhaiya05.github.io/Foldline/#install) · [**Review the bot's PR**](https://github.com/SahilRakhaiya05/foldline-invoice-demo/pull/1) · [Setup guide](docs/github.md)

[![Document checks](https://github.com/SahilRakhaiya05/Foldline/actions/workflows/document-qa.yml/badge.svg?branch=main)](https://github.com/SahilRakhaiya05/Foldline/actions/workflows/document-qa.yml) [![Northwind verification](https://github.com/SahilRakhaiya05/foldline-invoice-demo/actions/workflows/document-qa.yml/badge.svg?branch=main)](https://github.com/SahilRakhaiya05/foldline-invoice-demo/actions/runs/51382421334) [![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=SahilRakhaiya05_Foldline&metric=alert_status)](https://sonarcloud.io/dashboard?id=SahilRakhaiya05_Foldline)

## A real GitHub push lost 18 invoice rows

A [one-line change](https://github.com/SahilRakhaiya05/foldline-invoice-demo/commit/63141d310ddb8886d308f9b9bbd7d4ca49b990b3) made the Northwind Paper Studio invoice scroll on small screens. The $1,327.80 balance still printed. The list ended at NW-2006. A warehouse using that printout would have missed the remaining 18 items.

[GitHub Actions](https://github.com/SahilRakhaiya05/foldline-invoice-demo/actions/runs/51382421334) ran the repair on a hosted Ubuntu runner while the local worker was stopped. Tirion proposed a print rule. Omega coordinated two reprints. The [bot opened draft PR #1](https://github.com/SahilRakhaiya05/foldline-invoice-demo/pull/1) with a [three-line change](https://github.com/SahilRakhaiya05/foldline-invoice-demo/pull/1/files) and the three PDFs. The order uses fictional data.

[![Original invoice ending at NW-2006 and repaired page two ending at NW-2024](docs/northwind-comparison.png)](https://sahilrakhaiya05.github.io/Foldline/#proof)

| Open the actual PR file | Printed items | Matched text tokens | Pages | Final item |
| --- | ---: | ---: | ---: | --- |
| [Before · A4](https://github.com/SahilRakhaiya05/foldline-invoice-demo/blob/4f99afb1ed816db7625266e534c3f2d083a892c3/foldline-proof/repo-1798043540930/D002/before.pdf) | 6 / 24 | 64 / 189 | 1 | Missing |
| [After · A4](https://github.com/SahilRakhaiya05/foldline-invoice-demo/blob/4f99afb1ed816db7625266e534c3f2d083a892c3/foldline-proof/repo-1798043540930/D002/after.pdf) | 24 / 24 | 189 / 189 | 2 | NW-2024 |
| [Independent replay · US Letter](https://github.com/SahilRakhaiya05/foldline-invoice-demo/blob/4f99afb1ed816db7625266e534c3f2d083a892c3/foldline-proof/repo-1798043540930/D002/holdout.pdf) | 24 / 24 | 189 / 189 | 2 | NW-2024 |

The screen text digest stayed unchanged. The [stored report](evidence/northwind/report.json) records the SHA-256 of each PDF. The [source](https://github.com/SahilRakhaiya05/foldline-invoice-demo/commit/ca0643367e4fee46d2dbf82fa44c34a7b4bb9b7a) and the [bot commit](https://github.com/SahilRakhaiya05/foldline-invoice-demo/commit/4f99afb1ed816db7625266e534c3f2d083a892c3) both passed SonarQube Cloud analysis. This repair job took 14 minutes and 8 seconds. A reviewer still needs to check page breaks and approve the change.

~~~css
@media print {
  .items { height: auto; max-height: none; overflow: visible; }
}
~~~

## Check your own repository on every push

**From the browser** — [Open setup](https://sahilrakhaiya05.github.io/Foldline/#install), enter your GitHub repository and default branch, and select **Open GitHub setup**. Review the prefilled workflow and commit it on GitHub. For branch protection, propose it through a PR. If your editor loses the prefill, [download the same pinned workflow](https://sahilrakhaiya05.github.io/Foldline/document-qa.yml) and save it as **.github/workflows/document-qa.yml**.

**One-click installation with GitHub CLI** — Use Node 24, Git and [GitHub CLI](https://cli.github.com/) signed in with permission to write workflows. From a trusted Foldline checkout, run the installer below. It needs no npm dependencies.

~~~sh
git clone https://github.com/SahilRakhaiya05/Foldline.git
cd Foldline
npm run setup
~~~

Open the local link it prints. Enter **owner/repo** and the default branch. Click **Install workflow** once to commit the checks. The installer refuses to overwrite another workflow. End the setup session with Ctrl+C. Future runs continue on GitHub while your PC is off.

| Goal | Configuration |
| --- | --- |
| Inspect tracked documents | The default installation uses a read-only scan job. Open **Actions → Foldline** for the summary and downloadable report. |
| Open verified draft PRs | For public repos you administer, select **Enable automatic draft PRs** before installing. Enter the public SonarQube Cloud project key. The latest default-branch commit must already pass its quality gate. |
| Block missing content | Set **FOLDLINE_STRICT** to **true** and require the document-policy check in your branch rules. |
| Publish all three PDFs | Only for public test data, set **FOLDLINE_INCLUDE_PDFS** to **true**. By default, the PR includes metrics and hashes. |
| Copy the file locally | From Foldline, run **npm run integrate -- ../shop**, review the new workflow, commit it in shop and push. |

The draft option sets up the repair environment for your default branch, two Actions variables and GitHub's repository-wide permission to create and approve pull requests. Foldline only creates drafts. The [GitHub guide](docs/github.md) covers organization restrictions, manual setup, existing repositories and private data. No personal model key is required.

## How a push becomes a verified PR

~~~mermaid
flowchart TD
    push["Developer pushes a branch"] --> filter{"Default or feature branch?"}
    filter -->|"Generated foldline branch, tag or deletion"| skip["Skip to prevent loops"]
    filter -->|"Regular branch"| scan["Read-only checkout at the pushed SHA"]
    scan --> discover["List tracked documents and read foldline.json"]
    discover --> kind{"Document format"}
    kind -->|"Static HTML"| chrome["Chrome measures the screen and prints A4"]
    kind -->|"PDF, Office or text"| extract["Extract text and check required phrases"]
    kind -->|"Dynamic or unsupported"| export["Request a static export"]
    chrome --> measure["Compare text counts, required phrases, totals and page content"]
    extract --> report["Publish JSON and Markdown with counts and hashes"]
    export --> report
    measure --> report
    report --> policy["Optional strict check for missing or inconsistent content"]
    report --> eligible{"Default branch, repairs enabled and eligible HTML clipping?"}
    eligible -->|"No"| stop["Keep findings for review"]
    eligible -->|"Yes"| fresh["Fresh checkout in the restricted repair environment"]
    fresh --> sonar{"SonarQube passes for this exact SHA?"}
    sonar -->|"No"| hold["Stop publication"]
    sonar -->|"Yes"| omega["Omega starts a checkpointed workflow"]
    omega --> propose["Tirion diagnoses the scrolling container and proposes print CSS"]
    propose --> css{"Allowed selector and declarations?"}
    css -->|"No"| hold
    css -->|"Yes"| a4["Replay A4"]
    css -->|"Yes"| letter["Replay US Letter"]
    a4 --> verify{"Both pass and screen text unchanged?"}
    letter --> verify
    verify -->|"No"| hold
    verify -->|"Yes"| review["Tirion records a review"]
    review --> recheck{"Proof hashes, remote HEAD, source and gate still match?"}
    recheck -->|"No"| hold
    recheck -->|"Yes"| duplicate{"Matching PR already open?"}
    duplicate -->|"Yes"| keep["Keep the existing PR"]
    duplicate -->|"No"| draft["GitHub Actions creates a new branch and draft PR"]
    draft --> human["Maintainer checks the diff, page breaks and branch checks"]
~~~

The normal scan skips target application scripts. Automatic source edits cover static HTML with a single identifiable scrolling container. An incorrect total, ambiguous selector, stale gate or unverifiable replay prevents that document from being published. PDF, Office and text checks rely on expected content. Inspect the [format matrix](docs/repositories.md) for limits. Token matches do not prove reading order or visual alignment.

[Architecture](docs/architecture.md) · [Tirion build record](docs/build.md) · [Recovery journal](evidence/crash-1797962768507/events.jsonl) · [Overnight run and limitations](evidence/night-20261222174108715/README.md) · [MIT](LICENSE)

## Get started in a minute

Use Git and Node 24. This opens the included examples without a provider, model charges or a new overnight job.

~~~sh
git clone https://github.com/SahilRakhaiya05/Foldline.git
cd Foldline
npm ci
npm start
~~~

Open [the landing page](http://127.0.0.1:48125/#proof) for the Northwind repair. In [Repositories](http://127.0.0.1:48125/repositories), inspect the separate storefront example. Select **Show page 2** to see FL-1024. The original contains 70 of 188 expected text tokens. The two repaired outputs contain all 188. Page headers may repeat, so these counts measure expected content recovered, not total words printed.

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

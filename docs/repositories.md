# Inspect a document repository

For continuous checks, see [install on GitHub](github.md).

[Home](../README.md) · [Example draft pull request](https://github.com/SahilRakhaiya05/Foldline/pull/1) · [Invoice run log](../evidence/repo-1798040706103/events.jsonl)

## What a team gets

A developer points the Foldline CLI at a **local Git checkout**. Each supported document gets a result, and each eligible repair gets its own source candidate, patch, original and two new printouts. A separate command can open a draft PR. The web desk only reads local inspections. It cannot run commands or publish a branch.

![Actual repository desk with the three printed versions](repository-desk.png)

## Follow the data

~~~mermaid
flowchart TD
  A[Trusted Git checkout] --> B[Tracked files and foldline.json]
  B --> C{Format}
  C -->|HTML| D[Chrome screen text and A4 print]
  C -->|PDF or Office or text| E[Extract text and check required anchors]
  C -->|Dynamic or unsupported| F[Request static export]
  E --> G[Report findings]
  D --> H{One isolated overflow and lost text?}
  H -->|No| G
  H -->|Yes and repair enabled| I[Omega observe and Tirion diagnosis]
  I --> J{REFLOW?}
  J -->|No| K[Hold]
  J -->|Yes| L[Parse permitted declarations]
  L --> M[Reprint with patch on A4 and Letter]
  M --> N{All required text restored and screen unchanged?}
  N -->|No| K
  N -->|Yes| O[Save patch and two proof PDFs]
  O --> P[Check base revision on SonarQube]
  P --> Q[Tirion review]
  Q --> R{Complete evidence and passing gate?}
  R -->|No| K
  R -->|Yes| S[Review candidate locally]
  S -->|Explicit publish command| T[Confirm source, digests and remote HEAD]
  T --> U[Draft PR for a maintainer]
~~~

## Installation and trust boundary

Use a clean checkout of this project, Git, Node 24, Google Chrome and Python 3.10 or later. Start in the Foldline root. Run **npm ci** and **python -m pip install -r requirements.txt**. For repairs configure Tirion. For publishing authenticate GitHub CLI as a maintainer with push access. Check **npm run doctor** for the Foldline environment. It reports the Foldline gate, while each target inspection has its own project key.

The resolver checks fixed application directories. Use the following environment variables for nonstandard installations. Set them in your current shell. Never store tokens in configuration.

| Setting | Value |
|---|---|
| FOLDLINE_WORKSPACE | Absolute parent containing the checkout. Defaults to the parent of Foldline. Directory symlinks are rejected. |
| FOLDLINE_PYTHON | Absolute Python executable with PyMuPDF. An activated virtual environment is also recognized. |
| FOLDLINE_GIT, FOLDLINE_TIRION, FOLDLINE_GH | Absolute paths to Git, Tirion and GitHub CLI when needed. |
| FOLDLINE_PORT | Local proof desk port, default 48125. |

Windows example with an external repository under D drive

~~~powershell
$env:FOLDLINE_WORKSPACE = 'D:\projects'
$env:FOLDLINE_PYTHON = (Get-Command python.exe).Source
$env:FOLDLINE_GH = (Get-Command gh.exe).Source
npm run inspect -- D:\projects\shop --list
~~~

Use authorized local repositories and non-sensitive test data. The scanner enumerates tracked files rather than cloning or installing the target application. Chrome runs with JavaScript disabled. Network requests are intercepted. The renderer allows selected local stylesheets, images and fonts under the checkout. A static render cannot prove what a running application would produce. The browser and document libraries still parse input, so use trusted checkouts.

## Format support

| Input | Supported checks | Automatic edit |
|---|---|---|
| HTML, HTM | Visible DOM text against printed text, optional anchors, blank pages, horizontal overflow, missing image alt attributes, replacement glyphs and an optional total check | One uniquely selected overflowing class or ID, print CSS only |
| PDF | Embedded text, required phrases, replacement glyphs and pages with no extracted text | No. Edit the source template. No image OCR |
| DOCX, PPTX, XLSX | Paragraphs, slide text, worksheet values and shared strings | No. Content only, no native layout or formula recalculation |
| ODT, ODS, ODP | Extracted content.xml text | No. Content only |
| MD, TXT, CSV, TSV | UTF-8 text and required phrases | No. Content only |
| EJS, HBS, Twig, Vue, JSX, TSX, Liquid, Jinja, Nunjucks and Mustache | Inventory for files whose name or content looks document-related | Supply a rendered HTML export |
| DOC, XLS, PPT, RTF, Pages, Numbers and Keynote | Inventory only | Export to a supported format |

The category label is a heuristic for invoices, receipts, packing slips, labels, financial statements, contracts and reports. A category does not confer domain expertise. For instance, a signature phrase can be checked, but Foldline cannot judge the legal validity of a contract. Language checks cover normalized Unicode text. They do not certify translations, fonts, accessibility or every currency format.

### Define the content that must survive printing

Place **foldline.json** at the root of the target. Keys are exact tracked paths with forward slashes. Each required phrase is a case-insensitive, whitespace-normalized substring. Choose distinctive anchors rather than isolated short numbers. No phrase list means content-only files receive NEEDS EXPECTATIONS.

~~~json
{
  "documents": {
    "billing/invoice.html": { "required": ["INV-0032", "SKU-125", "$385.00"] },
    "records/contract.pdf": { "required": ["Delivery terms", "Signed by"] },
    "exports/receipt.txt": { "required": ["Payment received"] }
  }
}
~~~

For an invoice with no tax, discount or extra fee, put **data-line-total** on each amount element and **data-invoice-total** on the grand total. Values must use two decimal digits, an optional dollar, euro or pound symbol and no thousands separators. The check sums integer cents. An unsupported or inconsistent total prevents repair. It does not calculate unit prices, convert currencies or infer accounting rules.

### Run an inspection

~~~sh
npm run inspect -- ../shop --list
npm run inspect -- ../shop --file billing/invoice.html --file records/contract.pdf
npm run inspect -- ../shop --file billing/invoice.html --repair --sonar YOUR_PROJECT_KEY
~~~

No **--repair** means no model calls. When enabled, eligible documents can result in paid calls to the configured Tirion provider. The model receives workflow summaries. Its response can select height auto, max-height none and overflow visible. The selector comes from Chrome. The printed candidate is generated by inserting a style block before the closing head tag. Missing insertion points and existing Foldline markers fail closed.

The run prints an ID. Start **npm start**, open [Repositories](http://127.0.0.1:48125/repositories) and refresh. The desk lists up to 30 local runs and includes the recorded demonstration. Results stay under **repository-runs/RUN_ID/**. Each D-numbered folder contains measurements and available print evidence. Treat report files, screenshots, patches and PDF content as private until reviewed.

| Result | Interpretation |
|---|---|
| PASS | The checks available for this document passed |
| CONTENT LOSS | A required phrase or expected token is missing |
| TOTAL MISMATCH | Resolve source data before changing layout |
| CHECK LAYOUT / CHECK CONTENT | Inspect resource, text or layout warnings |
| NEEDS EXPORT / NEEDS EXPECTATIONS | More source evidence is needed |
| WORKFLOW FAILED / ERROR | No approval. Inspect the local journal and retry after fixing the cause |
| HOLD | No release decision. Inspect the gate, replay and agent output |
| REVIEW | Eligible for a draft after fresh checks. Human review is still required |

The CLI can finish successfully while reporting a finding. Automation should read the per-file decisions in report.json. Execution errors and failed agent workflows set a nonzero exit code. Files larger than 2 MiB, oversized Office archives, long PDFs and unsupported paths are limited. Select at most 150 candidates per invocation. This is a bounded review of the current checkout. It does not run continuously or commit changes on its own.

## Prepare and publish

Use the printed run ID and document ID. The first command creates a local proposal. The second explicitly publishes a draft on the origin repository. Replace placeholders with actual values.

~~~sh
npm run propose -- ../shop RUN_ID D001
npm run propose -- ../shop RUN_ID D001 --publish --repo OWNER/REPO
~~~

The command verifies a clean tracked checkout, source revision, original file digest, canonical CSS, saved candidate, A4 and Letter metrics and PDF hashes. Publishing requires REVIEW, a fresh exact-revision OK response for the chosen SonarQube Cloud project, the same GitHub origin, push rights and an unchanged remote default branch. It creates a branch with GitHub's API without checking it out. It never merges. An API failure after branch creation can leave a branch for manual review.

By default the draft includes the patch, numeric checks and PDF digests. **--include-pdfs** also commits three full PDFs. Use this only for reviewed, shareable material. The [sample PR](https://github.com/SahilRakhaiya05/Foldline/pull/1) uses a fictional invoice. Source and output bytes can contain real customer information in other projects. Check the new branch separately before merging. The base gate does not evaluate the proposed change.

~~~mermaid
sequenceDiagram
  participant Dev as Maintainer
  participant CLI as Foldline
  participant FS as Local evidence
  participant SQ as SonarQube Cloud
  participant GH as GitHub
  Dev->>CLI: Request a draft for a specific run and file
  CLI->>FS: Reconstruct CSS and compare source and PDF hashes
  CLI->>SQ: Require OK for the exact base revision
  CLI->>GH: Verify origin, default branch SHA and tracked source
  alt Any precondition fails
    CLI-->>Dev: Stop before opening a PR
  else Checks pass
    CLI->>GH: Create blobs, tree, commit and new branch
    CLI->>GH: Open draft with measurements and optional PDF links
    GH-->>Dev: Review the diff and PR checks
  end
~~~

## Limits of the proof

The repository comparator counts normalized alphanumeric tokens with multiplicity. It tolerates repeated page headers and can miss reordering, punctuation changes or extra tokens. Required phrases supplement the counts. A4 and Letter use the same order with different paper sizes. The structured dispatch workflow separately checks ordered line tuples and an extended order. Repository scans have Omega checkpoints within the repair graph, but this release only exposes process-resume commands for dispatch shifts.

[Discovery](../src/repo/discover.mjs) · [Rendering](../src/repo/render.mjs) · [PDF measurements](../src/repo/measure.py) · [Office extraction](../src/repo/office.py) · [Agent callbacks](../src/repo/agents.mjs) · [Proposal verification](../src/repo/proposal.mjs)

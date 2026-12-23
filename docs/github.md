# Automatic document checks on GitHub

A storefront invoice can show every item on screen and still lose rows when printed. Foldline checks the files in each pushed revision. Both the scan and the optional GitHub-hosted repair work without a personal model key. Once configured, neither needs a developer computer online.

[Copy the workflow](../.github/workflows/document-qa.yml) · [See an actual run](https://github.com/SahilRakhaiya05/Foldline/actions/runs/51376677639) · [Review the example PR](https://github.com/SahilRakhaiya05/Foldline/pull/1)

## One-click installation

[Open the public setup form](https://sahilrakhaiya05.github.io/Foldline/#install) to prefill the GitHub file editor. You choose the target, review the workflow and commit on GitHub. For a protected branch, open a PR. If the editor does not retain the prefill, download the workflow from the form.

For a direct install on a branch you can write, sign in with GitHub CLI on GitHub.com with workflow access and run **npm run setup** from a trusted Foldline checkout using Node 24. Open the loopback link it prints, enter the repository and default branch, then click **Install workflow**. It creates a single file with a commit through GitHub CLI. No GitHub token goes to the browser. End the temporary setup session with Ctrl+C.

For automatic repairs on a public repository you administer, first enable SonarQube Cloud analysis on the default branch and wait for a green analysis of its latest commit. In the same setup form, select **Enable automatic draft PRs** and enter the project key. This opts into the following changes.

1. Verify the base SHA and gate, then add the pinned workflow if absent.
2. Create **foldline-repair** with a deployment branch rule for the default branch, or check that an existing environment has that restriction.
3. Enable the repository-wide Actions permission to create and approve pull requests. GitHub bundles the permissions. Foldline only creates drafts.
4. Set **FOLDLINE_SONAR_PROJECT** and **FOLDLINE_REPAIR**. Leave PDF publishing off. A new installation requests a run. An identical existing workflow will use the settings on the next push.

A conflicting file, branch rule or variable needs manual review. Installation involves several GitHub requests. If one fails after the commit, check repository settings and the workflow before retrying. For manual setup, follow Option B below.

## Install in an existing repository

Start in a directory containing your Git checkout named shop. Substitute your repository path, including quotes around paths with spaces. For a target outside the workspace, set **FOLDLINE_WORKSPACE** to the absolute path of its parent directory before installation. Only Node 24 and Git are needed on the installation machine. The installer copies one file into shop. It leaves existing custom workflows alone and never commits or pushes for you.

~~~sh
git clone https://github.com/SahilRakhaiya05/Foldline.git
node Foldline/bin/install.mjs ./shop
cd shop
git add .github/workflows/document-qa.yml
git diff --cached -- .github/workflows/document-qa.yml
git commit -m "Check printed documents on push"
git push
~~~

Already inside Foldline? Run **npm run integrate -- ../shop**. For a second project repeat with **../warehouse**. Each repository has its own workflow, settings and reports. You can also copy [the workflow file](../.github/workflows/document-qa.yml) directly into the same path in any GitHub.com repository. Keep both Foldline references pinned to the same reviewed commit. For upgrades, compare the new workflow with your copy and review changes before committing.

Open **Actions → Foldline → check** in shop. Read the job summary and download the JSON and Markdown artifact within seven days. A green check means the inspection ran. Review the individual decisions. For a failing status on missing content, see strict mode below.

## Try a new project with a known failure

Create an empty repository on GitHub. From the folder containing Foldline, clone it and copy the [sample invoice](../examples/storefront/invoice.html). Replace OWNER and shop with your own names. These commands use Bash.

~~~sh
git clone https://github.com/OWNER/shop.git
node Foldline/bin/install.mjs ./shop
mkdir -p shop/templates
cp Foldline/examples/storefront/invoice.html shop/templates/invoice.html
cd shop
~~~

Save this **foldline.json** in shop. Paths are relative to the root with forward slashes. The invoice must keep its first and last item and the correct balance.

~~~json
{
  "documents": {
    "templates/invoice.html": {
      "required": ["FL-1001", "FL-1024", "$1327.80"]
    }
  }
}
~~~

~~~sh
git add .github/workflows/document-qa.yml templates/invoice.html foldline.json
git commit -m "Test invoice printing"
git push -u origin HEAD
~~~

Expect CONTENT LOSS on the invoice. Use the Actions workflow's **Run workflow** button on the default branch to repeat the check after configuring repairs. To try an existing clean export, add its exact path and required phrases to the same map. A removed or renamed expected file is reported as MISSING FILE. Update the map when moving documents intentionally. Avoid customer names, account numbers and other private data in test cases.

## What actually ran

The [Northwind demo](https://github.com/SahilRakhaiya05/foldline-invoice-demo) ran on GitHub with the desktop worker stopped. The [successful push run](https://github.com/SahilRakhaiya05/foldline-invoice-demo/actions/runs/51382421334) verified 189 of 189 tokens on both paper sizes. [GitHub Actions opened the draft](https://github.com/SahilRakhaiya05/foldline-invoice-demo/pull/1) with all three PDFs. The earlier test had stopped at publication because the publisher expected a human maintainer. The hosted publisher now checks the event, repository name and numeric ID, default branch and exact SHA. GitHub enforces the job token permissions.

### Earlier storefront example

The [first hosted scan](https://github.com/SahilRakhaiya05/Foldline/actions/runs/51376677639) on revision [0b67af4](https://github.com/SahilRakhaiya05/Foldline/commit/0b67af404921b9237f2719ac6e20c91474b8e232) inspected 21 tracked files. The sample invoice was the one eligible repair. It lost 118 tokens and one required phrase. PDFs without rules were flagged as needing expectations. The [current rules](../foldline.json) check the archived examples too. The deliberately clipped originals remain in the repository to exercise detection.

The [follow-up scan](https://github.com/SahilRakhaiya05/Foldline/actions/runs/51377553473) checked 22 files. Seventeen passed. It found the missing final item in both the archived original PDF and the invoice template, and flagged the three interactive screens for layout review. Only the template qualified for automatic repair.

A separate local worker ran on [7601afb](https://github.com/SahilRakhaiya05/Foldline/commit/7601afbe4391ac9f5806de47ab380fa807a0001f). After a provider timeout, a retry with Gemini Flash Lite completed the three Tirion steps under Omega. SonarQube Cloud returned OK for that revision. The publisher found [draft PR #1](https://github.com/SahilRakhaiya05/Foldline/pull/1) already open for this file and skipped a duplicate. The existing PR contains its own earlier PDFs.

| Worker measurement | Expected tokens recovered | Missing required phrases | Pages |
| --- | ---: | ---: | ---: |
| Original A4 | 70 / 188 | 1 | 1 |
| Repaired A4 | 188 / 188 | 0 | 2 |
| Repaired Letter | 188 / 188 | 0 | 2 |

## Choose one repair worker

~~~mermaid
flowchart TD
  A[Branch push] --> B[Read-only checkout]
  B --> C[Discover tracked documents and required phrases]
  C --> D[Render static HTML or extract document text]
  D --> E[Summary and measurement artifact]
  E --> F{Eligible clipping on default branch?}
  F -->|No| G[Report for human review]
  F -->|Hosted repair enabled| H[Protected repair job]
  I[Local worker polls default branch] --> J[Fresh clone and full inspection]
  H --> K{Sonar analysis matches the commit and passes?}
  J --> K
  K -->|No| G
  K -->|Yes| L[Omega coordinates Tirion diagnosis and CSS proposal]
  L --> M[Reprint A4 and Letter and compare screen text]
  M --> N{Both pass and review recorded?}
  N -->|No| G
  N -->|Yes| O[Recheck source, hashes, remote HEAD and gate]
  O --> P{Matching open draft or PR?}
  P -->|Yes| Q[Keep existing PR]
  P -->|No| R[Open draft with measurements and hashes]
  R --> S[Maintainer reviews page breaks and branch checks]
~~~

Both options require a public SonarQube Cloud project with analysis running on the target repository's default branch. Use the exact project key, for example **SahilRakhaiya05_Foldline** only when checking Foldline itself. The gate lookup uses the public Cloud API. Private Sonar projects and self-hosted SonarQube servers need a separate adapter. A new analysis can take time. Foldline retries stale or unavailable results for 12 ten-second intervals, then stops the attempt.

### Option A · Use your computer and existing Tirion setup

Keep a trusted Foldline installation separate from the repository being checked. Install Node 24, Chrome, Git, Python 3.10+, GitHub CLI and [Tirion](https://www.tirioncode.com/reference/getting-started/quickstart/). Sign into GitHub CLI with push access to the target. Configure a model in Tirion. From the Foldline directory run the following, substituting the real slug and project key.

~~~sh
npm ci
python -m pip install -r requirements.txt
npm run doctor
npm run watch -- OWNER/shop --sonar OWNER_shop --once
npm run watch -- OWNER/shop --sonar OWNER_shop --publish
~~~

The first worker command creates proof locally. The second checks the latest default-branch revision immediately and polls about once per minute while running. It can skip intermediate commits during rapid pushes. GitHub Actions still checks individual branch pushes. Omit **--publish** for local proof only. Add **--once** to force a single recheck. If a tool is outside the standard locations set FOLDLINE_GH, FOLDLINE_PYTHON or FOLDLINE_TIRION to its absolute executable path. FOLDLINE_TIRION_MODEL optionally selects a configured base model.

Stop with Ctrl+C or **npm run watch -- OWNER/shop --stop** from the same Foldline installation. A stop request is checked between operations. A sleeping or offline computer cannot process pushes. Restart the command after a reboot. Each worker uses a temporary clone and stores its latest report under **repository-runs/watch-OWNER+shop/**. Full local evidence remains under **repository-runs/repo-…/**. Backoff limits automatic attempts to three per revision per worker session. Provider calls may incur charges. Run only on trusted projects.

### Option B · Run entirely on GitHub

The hosted job runs on Ubuntu. A separate local worker is unnecessary. This is the configuration used by Foldline and the [Northwind invoice example](https://github.com/SahilRakhaiya05/foldline-invoice-demo).

1. Keep GitHub Actions enabled and allow the pinned actions in the workflow. Use a protected default branch. Review who can edit the workflow and push code.
2. Under **Settings → Environments**, create **foldline-repair**. Restrict deployments to the default branch. Leave environment secrets empty to use the runner CPU. A required reviewer will pause deployment, so omit that rule for unattended repairs. Keep the branch restriction in place.
3. Under **Settings → Secrets and variables → Actions → Variables**, set **FOLDLINE_SONAR_PROJECT** to the target project key. Configure SonarQube Cloud automatic analysis or your existing analysis workflow on that branch.
4. An administrator must decide whether to allow [GitHub Actions to create pull requests](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-github-actions-settings/managing-github-actions-settings-for-a-repository). GitHub bundles creation and approval in one permission. Foldline never approves or merges a PR. If your organization prohibits this setting, choose the local worker.
5. Set the repository variable **FOLDLINE_REPAIR** to **true**, then dispatch the workflow on the default branch. Set it to **false** to disable hosted publishing. GitHub supplies the job token. There is no personal access token to copy.

The scan job uses read-only contents access. The optional repair job gets contents and pull request write permissions. It checks out a fresh target without persisted credentials. Dependencies come from the pinned Foldline action. The target's npm scripts, builds and application JavaScript are never run by Foldline. The repair job verifies the SHA-256 of each download, then starts [llama.cpp](https://github.com/ggml-org/llama.cpp) on the runner loopback address. [Tirion](https://www.tirioncode.com/reference/models/local-and-offline/) runs in offline mode with [Qwen3 4B Instruct](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) through the [runner profile](../ci/runner.toml). The weights alone are about 2.5 GB per fresh repair job. The model process stops when inspection ends. The GitHub job requires network access to download dependencies and check the SonarQube analysis. GitHub Actions usage limits apply. Agent prompts use measured counts and constrained instructions. The GitHub token is explicitly supplied to the publication step. Review the current [GitHub workflow trigger rules](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow) before relying on downstream automation for bot-created branches.

### Optional settings

- To use a remote model instead, set **FOLDLINE_GEMINI_KEY** as an environment secret for foldline-repair. The [Gemini profile](../ci/tirion.toml) sends the measurement prompts to the configured provider and may incur API charges. Removing the secret restores runner inference.
- Only for public synthetic examples, set **FOLDLINE_INCLUDE_PDFS** to **true** as a repository variable to include before, after and holdout PDFs in the proposed commit. They become available to everyone who can see the branch. Leave this unset for normal projects.
- If a job fails, inspect the scan and repair logs separately. Confirm the action commit and SonarQube revision, release asset availability, model startup and draft permissions. Resolve the cause before retrying. Never bypass the quality gate to publish a candidate.

## Decide what should block a change

Set the repository variable **FOLDLINE_STRICT** to **true** for an independent document-policy job. It fails on CONTENT LOSS, TOTAL MISMATCH, CHECK CONTENT or MISSING FILE. Errors fail inspection itself. The optional policy job and repair job both depend on the scan, so an eligible fix can still be drafted. Choose required checks in your repository settings if desired. The sample repository keeps strict mode off because it includes deliberate failures.

| Result | Developer action |
| --- | --- |
| PASS | Check any important visual details manually. Text matching cannot prove spacing or reading order. |
| NEEDS EXPECTATIONS | Add phrases to foldline.json for PDFs, Office documents and text files. |
| NEEDS EXPORT | Supply a static HTML or PDF export for templates, unsupported formats or skipped files. |
| CHECK LAYOUT | Inspect scripts, missing assets, overflow or image labels. |
| CONTENT LOSS | Check the first missing row and required phrases. Only an unambiguous HTML scrolling container qualifies for repair. |
| CHECK CONTENT or TOTAL MISMATCH | Inspect blank pages, replacement characters or inconsistent line totals. Foldline leaves financial values untouched. |
| HOLD or WORKFLOW FAILED | Check model access, gate revision, replay and verification. Retry after resolving the issue. |
| REVIEW | Inspect the print-only diff, evidence and branch checks. Merge remains a human decision. |

## Boundaries and troubleshooting

- Branch pushes include nested branch names. Tags, deletions and generated **foldline/** branches are excluded. Fork pushes run in the fork if Actions is enabled there. The workflow does not run privileged code on incoming pull requests.
- Discovery is limited to supported tracked files outside hidden, vendor, build, dist and node_modules paths. CI supports up to 999 candidates, 2 MiB per file and 80 PDF pages. Larger sets fail the run or require exports. See the [format matrix](repositories.md). No OCR or automatic source repair for arbitrary binaries.
- The public artifacts include filenames, decisions, counts and hashes. Keep secrets out of filenames. Raw documents, screen images, prompts, model output, checkpoints and patches are excluded. Automatic PRs contain the HTML diff and measured proof. For public synthetic fixtures you can explicitly attach the three PDFs using the [manual command](repositories.md).
- A changed remote HEAD, unsupported filename, modified source, failed proof, stale gate or failed inspection blocks publication. The duplicate check matches the file-specific title, base and same-repository Foldline branch among the first 1,000 open PRs. Renaming a PR can defeat that match. Review or close a stale draft before requesting a replacement. If GitHub rejects PR creation after branch creation, check for an orphaned Foldline branch.
- Run **npm run inspect -- ../shop --list** to see discovery locally. Compare the SHA in the Actions report with the default branch and the latest Sonar analysis. Confirm the GitHub origin matches the supplied slug. For teams requiring manual approval, keep scans on and use the [local proposal command](repositories.md).

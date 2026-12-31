# Notebook Online: work

The work list for this repository, in [Tasklines](https://github.com/curtcox/todo/blob/v0.2.0/docs/formats/tasklines.md):
the only record of what is done and what is left. [todo/master_plan.md](todo/master_plan.md) holds the
design and the implementation record. Agents: see "Work tracking" in [AGENTS.md](AGENTS.md).

The owner requested direct commits on `main` (2026-11-09), overriding the plan's branch-per-phase
workflow. R execution is disabled by owner decision (2026-11-09); R source cells and format round
trips stay supported. HashBin is not registered, so saving stays disabled.

- @curt Owner can:decide,review,release,secrets,ops,legal
- @claude Coding agent can:js,python,css,html,tests,docs
- @hashbin hashbin.org, in ../hashbin.org
- @fragmentkit Fragment Kit, in ../Tools-for-pages-with-state-in-URL-fragments

## Phases

From the master plan's "Phases".

- [x] Skeleton and deploy ^skeleton
- [x] Notebook model and editor ^editor
- [x] Python kernel, linear mode ^python-kernel
- [x] Reactive mode ^reactive
- [x] SQL cells ^sql
- [x] marimo subset and widgets ^marimo
- [x] Formats: ipynb, marimo, percent, Quarto/MyST ^formats
- [x] HashBin and QR polish ^hashbin
  Save stays disabled until registration (`^canonical-launch`).
- [x] AI assistance ^ai
- [-] R kernel ^r-kernel after:webr-csp
  Port R Online's webR adapter, lazy start, `analyze.R` reactive graph for R cells, base graphics capture, `%%R` round-trips, optional R offline cache.
  Prove webR under SDK v0.4.0 (R Online runs it in v0.3.0's sandbox).
  Owner 2026-12-16 (asked in session): dropped with ^webr-csp; R Online covers R
- [x] Gallery, docs, offline packages ^gallery
- [ ] Canonical launch ^canonical-launch
  - [x] Register the HashBin app ^hashbin-register needs:ops who:curt #external done:2026-12-24
    REST and MCP registration are live and need apps:register (checked 2026-12-24). Left: an API key from hashbin.org/api-keys-create.html with apps:register and origin https://notebook.hashbin.page, then hashbin.org scripts/register-app.mjs --name 'Notebook Online' --redirect https://notebook.hashbin.page/
    Registered by Curt 2026-12-24 as app_ea82ec01-60c7-4075-bfbd-751e20c1c631; HashBin's public /api/publish/app confirms the name and return URL. Ready for Curt to tick
    Ticked at Curt's request; HashBin confirms app_ea82ec01-60c7-4075-bfbd-751e20c1c631
  - [x] Fill in the client ID ^client-id after:hashbin-register who:claude done:2026-12-24
    Claimed with --force: ^hashbin-register is Curt's to tick, but Curt registered the app on 2026-12-24 and HashBin's /api/publish/app confirms app_ea82ec01-60c7-4075-bfbd-751e20c1c631 for https://notebook.hashbin.page/ only
    In index.html; saving is offered at the canonical address and explained on the recovery site, which HashBin refuses. Chromium and WebKit tests cover both
  - [x] `hashbin.org` PR for the `notebook` slug and AI host origin, and its approval ^hashbin-pr needs:review who:curt after:hashbin-register done:2026-12-31
    Open for Curt: https://github.com/curtcox/hashbin.org/pull/275. After merging, dispatch deploy-ai-host.yml, then deploy-owned-apps.yml -f app=notebook
    Owner 2026-12-31 (asked in session): tick it. PR 275 was merged 2026-12-26. notebook.hashbin.page does not resolve yet: hashbin.org ^notebook-deploy.
  - [ ] Deploy canonical; live acceptance on both origins: links, CID, QR upload, 360 px, offline reload, Publish approved and cancelled ^live-acceptance who:claude after:client-id,hashbin-pr
    Owner 2026-12-31 (asked in session): agents may do this, production steps included. Limits: at most $25 in total across all repositories, from credit already there; never add money; no test that trips the emergency brake; the owner approves sign-ins. Hand back what only the owner can do.
    notebook.hashbin.page does not resolve yet: hashbin.org ^notebook-deploy comes first.
  - [ ] On the recovery site, replace the "not live yet" notice with a link that opens the current notebook at the canonical address ^save-handoff needs:js after:hashbin-pr

## Architecture cleanup

From the 2026-12-20 review in [todo/architecture.md](todo/architecture.md): state each constant and
behaviour once, declaratively, and keep model state behind the model. Each refactor preserves
behaviour; the full test suite passes before and after.

- [x] Reformat src/ and scripts/ into readable multi-line style, with no behaviour change ^readable-source needs:js who:claude done:2026-12-24
  Prettier 3.10.3 and Ruff 0.17.8 (src/py), tests included. Syntax trees of all 44 JS and 9 Python files match the previous commit; unit, Python and Chromium tests pass; gallery previews differ only by timestamps and ids, so they were kept
- [x] Cell-kind table: label, namespace, executable, enabled/disabled reason, Ace mode, percent and ipynb mapping; replace the kind lists and kind==='r' checks ^kind-registry needs:js after:readable-source who:claude done:2026-12-24
  src/model/cell-kinds.js states label, language, Ace mode, magic, kernelspec and disabled reason; every consumer reads it. ESLint (new, in npm run check) refuses literal kind comparisons. Visible changes: the menu says SQL, not Sql, and all R messages use one wording
- [x] Format table: id, label, extension, accept, sniff, import, export; derive sniff.js dispatch, the download dialog and the file input accept list ^format-registry needs:js after:readable-source who:claude done:2026-12-24
  src/formats/formats.js states label, extension, sniffer, importer and exporter; the download menu and the file picker's accept list read it. sniff.js is gone
- [x] Policy module for the Pyodide pin and URL, size limits, 750 ms debounce and 5 s automatic limit; pass values to the worker and check package.json agrees ^policy-constants needs:js after:readable-source who:claude done:2026-12-24
  src/policy.js states the Pyodide pin and every size and time limit; python-sandbox.js passes the worker its share. npm run check compares the pin with package.json, the pinned file URLs, the page and the docs. The graph builder moved to src/kernels/graph.js, so scheduler edits no longer make the gallery stale
- [x] Cell status enum and model methods for every state change; settings always pass normalize() ^model-state needs:js after:kind-registry who:claude done:2026-12-24
  src/model/cell-state.js has the status enum and every run-state change; settings, source, options and outputs change through Notebook methods, and settings are validated each time. ESLint refuses such writes outside src/model/
- [x] One owner for 'imports never auto-run' in place of the checks in sniff.js, load(), importers and openLocation ^import-autorun needs:js after:format-registry,model-state who:claude done:2026-12-24
  importNotebook in src/formats/formats.js is the only place that turns Auto-run off for imports; its report says so for every format. A test covers all five
- [x] Unify the staleness counters (loadRevision, Scheduler.version, Kernel.generation, Notebook.revision) into a documented scheme ^staleness-tokens needs:js after:model-state who:claude done:2026-12-24
  src/epoch.js documents the four lifetimes (kernel, run batch, cell changes, opening) and all four use its tokens
- [x] Split src/app.js: kernel-event reducer into the model layer; URL router, dialogs, offline UI and AI wiring into modules ^split-app needs:js after:model-state,policy-constants who:claude done:2026-12-24
  app.js is composition only (770 lines to 167). src/session.js owns the notebook, kernel and staleness rules without the page or the kit; router.js, sharing.js and modules in src/ui/ hold the rest. Session tests run in Node. Run stale and Restart and run all now also settle marimo state and refresh the outline, as Run all did
- [x] Narrow the globalThis.NotebookOnline test hook to a documented test API ^test-hook needs:js after:split-app who:claude done:2026-12-24
  src/test-api.js: tests get copies of state and the session's own actions, not the model, scheduler or views

## Architecture checks

Tools in `npm run check` and CI that would have flagged the cleanup findings
([todo/architecture.md](todo/architecture.md), "Checks to prevent recurrence").

- [x] Survey tools that would have flagged the cleanup findings (formatter, duplication, module boundaries, bypass lint, Python lint); record choices and pins in todo/architecture.md ^arch-tools-survey needs:js who:claude done:2026-12-24
  Prettier, jscpd, ESLint core rules and Ruff, each tried on this code; pins and reasons in todo/architecture.md. dependency-cruiser and Biome not needed
- [x] Run npm run check in CI before deploy (test.yml and deploy.yml run tests only) ^check-in-ci needs:js who:claude done:2026-12-24
  Already so: the shared test.yml@v2 unit job runs npm run check, and deploy.yml's deploy needs that job. Seen in the log of run 51427535473. Finding 11 in todo/architecture.md corrected
- [x] Formatter check in npm run check ^format-check needs:js after:arch-tools-survey,readable-source who:claude done:2026-12-24
  npm run check starts with prettier --check over src, scripts, tests and the root modules; CI runs it before deploy
- [x] Duplicate code and duplicate literal detection in npm run check, with a threshold ^dup-check needs:js after:arch-tools-survey who:claude done:2026-12-24
  npm run duplicates (jscpd 5.4.4) in npm run check, limit 0.2% of lines; literals are covered by ^bypass-lint, see todo/architecture.md
- [x] Module-boundary rules in npm run check: who may import the kit, write model state, or reach the kernel ^layer-check needs:js after:arch-tools-survey,split-app who:claude done:2026-12-24
  eslint.config.mjs LAYERS: what each folder may not import; tried on 13 pretend files
- [x] Lint rules for bypass patterns: literal kind comparisons, policy literals and model-state writes outside their owners ^bypass-lint needs:js after:arch-tools-survey,kind-registry,policy-constants,model-state who:claude done:2026-12-24
  eslint.config.mjs: kind comparisons, state writes, and size, delay and Pyodide literals outside their owners
- [x] Python lint for src/py/ in npm run test:python or npm run check ^python-lint needs:python after:arch-tools-survey who:claude done:2026-12-24
  npm run test:python runs ruff check and ruff format --check first (Ruff 0.17.8 in tests/requirements.txt), in CI too. The 19 findings are fixed; one blind except is kept with its reason, since cells may raise anything
- [x] Document the architecture checks in AGENTS.md Checks, and confirm they gate deploy ^arch-checks-release needs:docs after:check-in-ci,format-check,dup-check,layer-check,bypass-lint,python-lint who:claude done:2026-12-24
  AGENTS.md Checks; deploy.yml needs the shared test job, which runs npm run check
- [x] Update test tools with security alerts: marimo to 0.23.15 or later in tests/requirements.txt, and ws through npm audit fix ^dev-dep-alerts needs:python who:claude done:2026-12-24
  marimo 0.23.16, ws 8.23.4; npm audit finds nothing; Python, cross-tool and runtime tests pass
- [x] Make gallery renders repeatable: fixed matplotlib date and SVG id salt, and no object address in the marimo preview ^gallery-repeatable needs:js who:claude done:2026-12-24
  Two renders in a row were byte-identical; the marimo preview now shows its text

## Owner decisions

- [x] webR needs CSP `'unsafe-eval'`: approve it for this page, move it to the opaque R frame only, or ship without R ^webr-csp needs:decide who:curt done:2026-12-16
  Option (b) needs SDK v0.4.0's sandbox to allow a per-frame policy.
  Owner 2026-12-16 (asked in session): ship without R; no unsafe-eval
- [x] Review the shared workflows' `v3` tag before moving from `v2` ^workflows-v3 needs:js who:claude done:2026-12-24
  Owner 2026-12-16 (asked in session): go to v6: review the v2 to v6 changes, report anything risky, and move only if CI passes
  Moved to v6. Reviewed v2 to v6: pages.yml unchanged; test.yml adds working-directory, a newer upload-artifact, a 15 min browser install limit and apt mirrors ranked by speed (some plain HTTP and third-party; apt still checks signatures); kit-check.yml adds an opt-in for kits without the browser engine. Nothing risky for this app. All jobs passed on v6 in run 51699088386 before main moved

## Diagnostics

- [x] Fragment Kit releases "Report a problem" (its ^diag-kit) ^diag-ready who:fragmentkit #external done:2026-12-27
  Fragment Kit v0.12.0 is released (2026-12-23) with it
  Finished in Tools-for-pages-with-state-in-URL-fragments as ^diag-kit on 2026-12-23 (tasklines audit --fix)
- [x] "Report a problem": send a diagnostic log through SubEtha ^diagnostics needs:tests who:claude after:diag-ready done:2026-12-23
  Owner decisions 2026-12-22. An app sends a log only when the person agrees: they press "Report a problem", or accept the offer made after an error. They see exactly what will be sent first. Tokens, keys and message contents are always removed. Reports are encrypted on the sender's device; only the topic's owner, and agents the owner gives a read-only key, can read them. Everyone can report, signed in or not. An unpaid user can send 5 reports an hour and 20 a day from one device; a report sent in parts counts once.
  Take it from the pinned Fragment Kit release, set this app's topic in its configuration (none in a fork until its owner sets one), and record this app's own steps and errors. Leave out cells and their output unless the person adds them. Test that reporting works signed out, that planted secrets are removed, and that nothing is sent without agreement. Disclose it where the app says what it sends.
  Claimed with --force: ^diag-ready is external and stays open here, but Fragment Kit v0.12.0 is released
  Fragment Kit v0.12.0: button, offer after errors, steps (opened a notebook, ran cells, imported, downloaded), docs/problem-reports.md. The kit's contract tests run here signed out against a fake relay: planted text, key and address are absent, nothing is sent before Send, no button without a topic. Errors in the reader's own cells and files get no button. Chromium and phone size here; CI runs the rest. Off until the owner makes a topic (subetha reports init @you/notebooks-reports) and sets feedback.problemReports in fragment-kit.config.json.
  Now on Fragment Kit v0.12.1: an error is reported without its message when the document can't be read, and the report panel loads its QR code only when used

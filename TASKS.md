# Notebook Online: work

The work list for this repository, in [Tasklines](https://github.com/curtcox/todo/blob/v0.1.0/docs/formats/tasklines.md):
the only record of what is done and what is left. [todo/master_plan.md](todo/master_plan.md) holds the
design and the implementation record. Agents: see "Work tracking" in [AGENTS.md](AGENTS.md).

The owner requested direct commits on `main` (2026-11-09), overriding the plan's branch-per-phase
workflow. R execution is disabled by owner decision (2026-11-09); R source cells and format round
trips stay supported. HashBin is not registered, so saving stays disabled.

- @curt Owner can:decide,review,release,secrets,ops,legal
- @claude Coding agent can:js,python,css,html,tests,docs
- @hashbin hashbin.org, in ../hashbin.org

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
  - [ ] Register the HashBin app ^hashbin-register needs:ops who:curt #external
  - [ ] Fill in the client ID ^client-id after:hashbin-register
  - [ ] `hashbin.org` PR for the `notebook` slug and AI host origin, and its approval ^hashbin-pr needs:review who:curt after:hashbin-register
  - [ ] Deploy canonical; live acceptance on both origins: links, CID, QR upload, 360 px, offline reload, Publish approved and cancelled ^live-acceptance needs:ops who:curt after:client-id,hashbin-pr

## Owner decisions

- [x] webR needs CSP `'unsafe-eval'`: approve it for this page, move it to the opaque R frame only, or ship without R ^webr-csp needs:decide who:curt done:2026-12-16
  Option (b) needs SDK v0.4.0's sandbox to allow a per-frame policy.
  Owner 2026-12-16 (asked in session): ship without R; no unsafe-eval
- [ ] Review the shared workflows' `v3` tag before moving from `v2` ^workflows-v3 needs:js
  Owner 2026-12-16 (asked in session): go to v6: review the v2 to v6 changes, report anything risky, and move only if CI passes

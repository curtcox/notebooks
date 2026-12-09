# Notebook Online

Build-free static browser notebook app. The owner requests direct commits and pushes on main.

## Contracts

- Follow todo/master_plan.md. Keep implementation status honest; owner setup and external deployments are separate from implementation.
- Fragment Kit v0.8.1 is immutable. Verify its manifest; shared CI workflows stay @v2.
- Pyodide 314.0.7 runs only in a worker inside the SDK v0.4.0 opaque sandbox. No user code in an editor-origin worker. Hide inherited storage, script and nested worker APIs before user code. Stop kills the kernel; ignore messages from prior generations.
- Preserve Python namespace between cells. Reactive edits debounce 750 ms. Automatic execution is limited to five seconds after package loading. Manual execution offers Stop.
- Text uses textContent. User HTML uses empty-sandbox iframes with restrictive CSP; SVG uses inert images. Widgets are validated specs rendered by trusted code.
- R execution is disabled by explicit owner decision (2026-11-09). Do not add unsafe-eval. Keep R sources and format round trips.
- Imports never auto-run. AI acceptance never auto-runs. Incoming links never silently overwrite existing drafts. Sharing and HashBin save source/settings only.
- HashBin client ID remains empty until registration. No credentials on this shared origin. Canonical return URL: https://notebook.hashbin.page/ (exact).
- Prefix storage and caches notebookonline. Offline assets are atomically hash verified; never change vendor pins in place.
- Original code is MIT by owner decision. Preserve vendor and lineage licenses.

## Checks

Run npm test, npm run test:python, npm run test:browser (BROWSER=firefox/webkit as needed).
TEST_PACKAGES=1 npm test exercises the pinned Python runtime. npm run test:formats checks real format tools.
After shipped changes: npm run docs, npm run gallery when examples change, npm run offline, npm run check.
Never claim deployment without checking the workflow and live page.

## Ecosystem principles

This repository is part of the 256t ecosystem and follows
[PRINCIPLES.md](https://github.com/curtcox/Tools-for-pages-with-state-in-URL-fragments/blob/main/PRINCIPLES.md).
Where these instructions and the principles disagree, the principles win unless a deviation below
says otherwise. Do not add an undeclared deviation: if a task needs one, ask the owner, and record
it here once approved (PRINCIPLES.md §13).

### Deviations

From the first audit against the default branch on 2026-12-09. Each entry is backed by evidence in
this repository; rules not yet checked are listed separately. Remove an entry when it is fixed.

- **§5.4 (fleet decision pending)** Opening a link runs the document's code in the sandbox unless the
  link has `run=0`. This follows Fragment Kit's `run` default (`run: params.get('run') !== '0'` in
  `core/url-state.js`), which conflicts with §5.4 as written. Plan: the owner decides once for the
  whole fleet, either to make incoming links wait for an explicit Run or to amend §5.4 to allow
  sandboxed auto-run.
  Here this happens when the document's `autorun` setting is on (`src/app.js`).

Not yet audited: §5.5 and §7.2 (ipynb/Quarto/MyST/marimo/percent importers), §7.6, §10.1 (disclosure
of the Pyodide and package CDN destinations), §11.

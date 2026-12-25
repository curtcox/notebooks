# Architecture cleanup

Review of 2026-12-20. Tasks live in [TASKS.md](../TASKS.md) under "Architecture cleanup" and
"Architecture checks"; this file holds the findings and the intended design.

## Findings

The layering is sound: `model/`, `kernels/`, `formats/` and `ui/` are separate, the vendored kit is
immutable and verified, `Kernel` is generic over a worker factory, `normalize()` is the single
document validator, and generated files (`offline.config.json`, docs, gallery) are checked for drift.
Inside the app, however, core ideas are restated procedurally in many places:

1. **Cell kinds.** `KINDS` lists the kinds, but their meaning is re-derived: the executable list
   `['python','sql','r']` appears six times in `src/kernels/scheduler.js`; `kind==='r'` appears in
   nine places across six files. The owner decision to disable R is one inline branch in the
   scheduler, with separate wording in `src/app.js` and `src/ui/cell-list.js`.
2. **Formats.** `src/formats/sniff.js` dispatches with if/else chains; the download dialog in
   `src/app.js` keeps its own format/label list; `index.html` has its own `accept=` list.
3. **Policy constants.** The Pyodide pin and CDN URL appear in `index.html`,
   `scripts/package-pins.mjs`, `src/kernels/python-sandbox.js`, `src/kernels/python-worker.js` and
   `package.json`. The 750 ms debounce appears in `app.js` and `scheduler.js`; the 5 s automatic
   limit in `scheduler.js` and `ai.mjs`; the 50 MiB import limit twice in `app.js`; the 5 MiB
   document limit in `notebook.js` and `ipynb.js`; the heading regex twice in `app.js`.
4. **Cell status** is untyped strings (`'stale'`, `'ok'`, `'possibly stale'`, `'previous kernel'`,
   `'disabled'`, `'stopped'`) written from several modules.
5. **Model encapsulation is bypassed.** `app.js` and the scheduler assign `cell.status`,
   `cell.outputs`, `model.settings`, `model.cells` and `model.revision` directly. AI apply sets
   settings without `normalize()`; `load()` patches cells and metadata after `model.load()`.
6. **Four staleness counters**: `loadRevision` (app), `Scheduler.version`, `Kernel.generation`,
   `Notebook.revision`, each guarding a race found separately.
7. **"Imports never auto-run"** is enforced in about five places (`sniff.js` twice, `load()`, the
   percent and marimo importers, `openLocation`) rather than owned by one.
8. **`src/app.js`** (21 KB, ~146 lines) mixes wiring, kernel output reduction (including
   `update_display_data`), URL intent routing, dialogs, offline UI and AI.
9. **Dense source**: 48 lines in `src/` and `scripts/` exceed 400 characters, which hides
   duplication and makes diffs hard to review.
10. **Test hook**: browser tests drive `globalThis.NotebookOnline`, which pulls internals outward.
11. **CI and `npm run check`** (corrected 2026-12-24): the review said CI runs tests only. The
    shared `test.yml` that both workflows call has run `npm run check` in its unit job since `v2`,
    and `deploy.yml` needs that job, so whatever joins `npm run check` gates deploy.

## Intended design

- One **cell-kind table** (label, language namespace, executable, enabled and disabled reason, Ace
  mode, percent magic, ipynb mapping) that every consumer reads.
- One **format table** (id, label, extension, accept, sniff, import, export) from which sniffing,
  the download dialog and the file input's `accept` are derived.
- One **policy module** for the runtime pin and URL, size limits, debounce and automatic-run limit.
  The worker receives the values when the sandbox is created; `check` asserts `package.json` agrees.
- A **status enum** and model methods for every state change; settings always pass `normalize()`.
- `app.js` reduced to composition; kernel-event reduction moves to the model layer.

Every refactor keeps the contracts in AGENTS.md and is behaviour-preserving: the full test suite
(unit, Python, browser, formats) must pass before and after.

## Checks to prevent recurrence

Candidates to evaluate (dev-time only; the shipped page stays build-free, and pins follow the
offline and vendor rules):

- a formatter in check mode (for example Prettier) for readable diffs;
- copy/paste and duplicate-literal detection (for example jscpd, or an ESLint rule set);
- module-boundary rules (for example dependency-cruiser): `ui/` and `formats/` may not write model
  state, only `fragment-config.mjs` imports the vendored kit entry, and so on;
- project lint rules for bypass patterns: literal kind comparisons outside the kind table, numeric
  policy literals outside the policy module, assignments to `model.*`/`cell.status` outside the model;
- Python lint (for example Ruff) for `src/py/`;
- running the new checks from `npm run check`, which CI already runs before deploy (finding 11).

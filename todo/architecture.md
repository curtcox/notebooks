# Architecture cleanup

Review of 2026-12-20. Tasks live in [TASKS.md](../TASKS.md) under "Architecture cleanup" and
"Architecture checks"; this file holds the findings and the intended design.
The findings describe the code as reviewed; they were fixed by 2026-12-24.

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

Surveyed 2026-12-24 by running each candidate on a formatted copy of `src/` and `scripts/`. All are
exact-pinned dev tools; the shipped page stays build-free. They join `npm run check` or
`npm run test:python`, both of which already gate deploy (finding 11).

| Need | Choice | Why | Finding it flags |
| --- | --- | --- | --- |
| Formatter | Prettier 3.10.3 (MIT, no dependencies) | Formats JS and CSS without changing the syntax tree | 9 |
| Duplicate code | jscpd 5.4.4 (MIT, one native binary per platform) | Under 5 s; found 3 small clones (0.25% of lines) at 40 tokens / 4 lines | 1, 2 |
| Module boundaries, bypass patterns, unused names | ESLint 10.17.0 core rules (MIT) | `no-restricted-imports` and `no-restricted-syntax` with a per-file owner; no plugins | 1, 3, 4, 5 |
| Python lint and format | Ruff 0.17.8 (MIT), in `tests/requirements.txt` | One tool for both; the trial listed 62 lint findings in `src/py/` and `tests/` | 9 |

Not chosen:

- **dependency-cruiser 18.9.1**: only adds import-cycle detection over ESLint's rules, and the trial
  found no cycles. Reconsider if one appears.
- **Biome 2.6.12**: a second formatter and linter in one, but its restricted-syntax rules need GritQL
  plugins, where ESLint takes plain selectors.
- **A generic duplicate-literal rule**: it needs an ESLint plugin and mostly reports DOM and MIME
  strings. The policy literals that matter are named one by one in the bypass rules instead.

Rules to write, each with the owning module exempt:

- only `fragment-config.mjs`, `ai.mjs`, `hashbin.mjs` and `python-sandbox.js` import the vendored kit;
  `ui/` and `formats/` may not write model state;
- no literal kind comparisons outside the kind table, policy literals outside the policy module, or
  assignments to model settings, cells, revision or cell status outside the model.

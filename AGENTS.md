# Notebook Online

Build-free static browser notebook app. The owner requests direct commits and pushes on main.

## Contracts

- Follow todo/master_plan.md; track what is done and left in TASKS.md (see Work tracking). Keep implementation status honest; owner setup and external deployments are separate from implementation.
- Fragment Kit v0.12.1 is immutable. Verify its manifest; shared CI workflows stay @v6 (owner decision, 2026-12-16).
- Pyodide 314.0.7 runs only in a worker inside the SDK v0.4.0 opaque sandbox. No user code in an editor-origin worker. Hide inherited storage, script and nested worker APIs before user code. Stop kills the kernel; ignore messages from prior generations.
- Preserve Python namespace between cells. Reactive edits debounce 750 ms. Automatic execution is limited to five seconds after package loading. Manual execution offers Stop.
- Text uses textContent. User HTML uses empty-sandbox iframes with restrictive CSP; SVG uses inert images. Widgets are validated specs rendered by trusted code.
- R execution is disabled by explicit owner decision (2026-11-09). Do not add unsafe-eval. Keep R sources and format round trips.
- Imports never auto-run. AI acceptance never auto-runs. Incoming links never silently overwrite existing drafts. Sharing and HashBin save source/settings only.
- HashBin client ID (public, registered 2026-12-24): app_ea82ec01-60c7-4075-bfbd-751e20c1c631, only for the return URL https://notebook.hashbin.page/ (exact). The recovery site gets no client ID, so saving is off there. No credentials on this shared origin.
- Prefix storage and caches notebookonline. Offline assets are atomically hash verified; never change vendor pins in place.
- Original code is MIT by owner decision. Preserve vendor and lineage licenses.

## Checks

Run npm test, npm run test:python, npm run test:browser (BROWSER=firefox/webkit as needed).
Python tools come from tests/requirements.txt: install it in .venv and put .venv/bin first on PATH.
npm run format and ruff format fix layout; npm run check and npm run test:python refuse unformatted files.
npm run check also enforces the architecture, and deploy waits for it:

- npm run lint (eslint.config.mjs) refuses imports across layers (LAYERS), and kind comparisons,
  notebook state writes, size limits, delays and Pyodide URLs outside the module that owns them.
  Each message names the owner. Use the owner; change a rule only when the design changes.
- npm run duplicates (.jscpd.json) refuses repeated code over 0.2% of lines. Share it, don't raise the limit.
TEST_PACKAGES=1 npm test exercises the pinned Python runtime. npm run test:formats checks real format tools.
After shipped changes: npm run docs, npm run gallery when examples change, npm run offline, npm run check.
Never claim deployment without checking the workflow and live page.

## Work tracking

Work is tracked in [TASKS.md](TASKS.md), a
[Tasklines](https://github.com/curtcox/todo/blob/v0.2.0/docs/formats/tasklines.md) list:
the only record of what is done, in progress and left.
Plans in `todo/` hold the design; their tasks link to them.
Run the command line as `npx tasklines` (below as `tl`).
Use it instead of editing the list by hand when it can make the change: its edits are read back and refused if anything else would change.

1. At the start, `tl next --who claude` lists what you can do (a hook prints it).
   `tl show REF` explains a task.
2. Before working on a listed task, claim it: `tl start REF --who claude`. Commit
   the claim on its own.
3. Add a note for the next session only when there is something it needs:
   `tl note REF "…"`, one line.
4. Finish with evidence, in the commit with the work: `tl done REF --note "…"`.
   Or give it back with a reason: `tl release REF --who claude --note "…"`. Name
   the task's `^id` in the commit message.
5. New work found along the way: `tl add "Title" [fields]`, with `after:` or
   `needs:` if it waits on something. Don't start it unless asked.

- When the owner answers a decision task in a session, tick it and quote the answer. "Not now"
  is an answer too: `tl defer REF --until DATE`, or `--after NAME` for what it waits for.
- `[/]` means someone is working on it now. When work stops, release it and say what is left.
- Put notes in single quotes, or the shell replaces `$` and backquotes.
- Never tick a task assigned to someone else, or tagged `#external`; add a note
  instead. Tasks needing secrets, dashboards, payment or legal decisions are
  `who:curt`: prepare what can be prepared in code, then say what is left.
- Never use `--force` to get past a refusal without saying why in a note.
- Steps within one session stay in the session's own todo list, not here.
- Never put secrets in the list. Name what is needed: `needs:"npm token"`.
- CI runs `tl check --strict`, so the list must stay free of warnings.

## Ecosystem principles

This repository is part of the 256t ecosystem and follows
[PRINCIPLES.md](https://github.com/curtcox/Tools-for-pages-with-state-in-URL-fragments/blob/main/PRINCIPLES.md).
Where these instructions and the principles disagree, the principles win unless a deviation below
says otherwise. Do not add an undeclared deviation: if a task needs one, ask the owner, and record
it here once approved (PRINCIPLES.md §13).

### Deviations

From the first audit against the default branch on 2026-12-09. Each entry is backed by evidence in
this repository; rules not yet checked are listed separately. Remove an entry when it is fixed.

None found in the first audit.

Not yet audited: §5.5 and §7.2 (ipynb/Quarto/MyST/marimo/percent importers), §7.6, §10.1 (disclosure
of the Pyodide and package CDN destinations), §11.

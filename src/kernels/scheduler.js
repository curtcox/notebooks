import {Epoch} from '../epoch.js';
import {canRun, disabledReason, isCode} from '../model/cell-kinds.js';
import {
  isCurrent,
  markBlocked,
  markDisabled,
  markKernelGone,
  markPossiblyStale,
  markQueued,
  markRunning,
  markStale,
  recordAnalysis,
  recordFailure,
  recordResult,
} from '../model/cell-state.js';
import {AUTOMATIC_LIMIT_MS, EDIT_DEBOUNCE_MS} from '../policy.js';
import {buildGraph, descendants} from './graph.js';
export class Scheduler {
  constructor({
    model,
    kernel,
    onChange = () => {},
    onStatus = () => {},
    onDone = () => {},
    timers = globalThis,
  }) {
    Object.assign(this, {model, kernel, onChange, onStatus, onDone, timers});
    this.batch = new Epoch();
    this.previousDefs = new Map();
    this.graph = {nodes: new Map(), errors: new Map(), order: []};
    this.busy = false;
    this.stateEvents = new Set();
    this.editedAffected = new Set();
  }
  async analyze() {
    const isUnchanged = this.model.changes.token(),
      cells = [...this.model.cells];
    const analyses = cells.some(c => canRun(c.kind))
      ? await this.kernel.analyze(cells)
      : cells.map(() => ({defs: [], refs: [], deletes: []}));
    if (!isUnchanged()) throw Error('Notebook changed during analysis.');
    this.graph = buildGraph(cells, analyses);
    cells.forEach((cell, i) => {
      // Graph errors only advise in linear mode.
      const error =
        this.model.settings.mode === 'reactive' ? this.graph.errors.get(cell.id) : undefined;
      recordAnalysis(cell, analyses[i], error);
      this.onChange(cell.id);
    });
    return this.graph;
  }
  mark(ids) {
    for (const id of descendants(this.graph, ids)) {
      const cell = this.model.cells.find(c => c.id === id);
      if (cell) {
        markStale(cell);
        this.onChange(id);
      }
    }
  }
  edit(id, {auto = true} = {}) {
    this.timers.clearTimeout(this.debounce);
    this.batch.advance();
    if (this.busy) this.stop('Notebook changed — kernel restarted.');
    if (id) {
      for (const affected of descendants(this.graph, [id])) this.editedAffected.add(affected);
      this.mark([id]);
    }
    this.debounce = this.timers.setTimeout(() => {
      this.refresh(id, auto).catch(error => this.onStatus(error.message));
    }, EDIT_DEBOUNCE_MS);
  }
  async refresh(id, auto) {
    await this.analyze();
    const ids = id
      ? [...new Set([id, ...this.editedAffected])]
      : this.model.cells.filter(c => isCode(c.kind)).map(c => c.id);
    this.editedAffected.clear();
    this.mark(ids);
    if (auto && this.model.settings.mode === 'reactive' && this.model.settings.autorun)
      await this.run({ids, automatic: true, analyzed: true});
  }
  async run({ids = null, automatic = false, analyzed = false, descendantsOnly = false} = {}) {
    this.timers.clearTimeout(this.debounce);
    if (this.busy) {
      this.onStatus('A batch is already running. Use Stop to restart.');
      return;
    }
    const isCurrentBatch = this.batch.advance();
    this.busy = true;
    this.onStatus('Preparing notebook…');
    try {
      if (!analyzed) await this.analyze();
      if (!isCurrentBatch()) return;
      const reactive = this.model.settings.mode === 'reactive',
        selected = ids ? new Set(ids) : null;
      if (reactive && selected && !descendantsOnly) {
        for (const affected of this.editedAffected) selected.add(affected);
        this.editedAffected.clear();
      }
      let wanted = selected
        ? reactive
          ? descendants(this.graph, selected)
          : selected
        : new Set(this.model.cells.map(c => c.id));
      // A manual reactive run first resolves stale/missing ancestors, then descendants.
      if (reactive && selected && !descendantsOnly) {
        const visit = id => {
          for (const parent of this.graph.nodes.get(id)?.parents ?? []) {
            const c = this.model.cells.find(c => c.id === parent);
            if (c && !isCurrent(c) && !wanted.has(parent)) {
              wanted.add(parent);
              visit(parent);
            }
          }
        };
        for (const id of [...wanted]) visit(id);
      }
      if (descendantsOnly && selected) for (const id of selected) wanted.delete(id);
      const list = reactive
        ? this.graph.order.map(id => this.graph.nodes.get(id).cell)
        : this.model.cells;
      if (!ids || !this.previousDefs.size) await this.kernel.resetInput(this.model.settings.stdin);
      // Deletions remove their old definitions even when no surviving cell references them.
      for (const [oldId, names] of this.previousDefs)
        if (!this.model.cells.some(c => c.id === oldId && canRun(c.kind) && !c.options.disabled)) {
          await this.kernel.deleteNames(names);
          this.previousDefs.delete(oldId);
        }
      if (reactive)
        await this.kernel.deleteNames([
          ...new Set([...wanted].flatMap(id => this.previousDefs.get(id) ?? [])),
        ]);
      const failed = new Set(this.graph.errors.keys());
      this.automatic = automatic;
      this.elapsed = 0;
      for (const cell of list) {
        if (!isCurrentBatch()) return;
        if (!wanted.has(cell.id) || !isCode(cell.kind) || cell.options.disabled) continue;
        if (disabledReason(cell.kind)) {
          markDisabled(cell, disabledReason(cell.kind));
          failed.add(cell.id);
          this.onChange(cell.id);
          continue;
        }
        if (
          reactive &&
          (this.graph.errors.has(cell.id) ||
            [...this.graph.nodes.get(cell.id).parents].some(p => failed.has(p)))
        ) {
          markBlocked(cell, this.graph.errors.get(cell.id) ?? 'Stale (ancestor error or stopped)');
          failed.add(cell.id);
          this.onChange(cell.id);
          continue;
        }
        markQueued(cell);
        this.current = cell;
        this.onChange(cell.id);
        // Reactive names were removed together before the batch. Deleting again here
        // can erase a value that an earlier cell has just taken ownership of.
        const result = await this.kernel.run(cell, {reactive});
        this.clearLimit();
        if (!isCurrentBatch()) return;
        const complete = recordResult(cell, result);
        this.previousDefs.set(cell.id, cell.analysis?.defs ?? []);
        if (!complete) failed.add(cell.id);
        this.onChange(cell.id);
        if (!reactive && cell.analysis) {
          for (const other of this.model.cells)
            if (
              other !== cell &&
              other.analysis?.refs.some(ref => cell.analysis.defs.includes(ref)) &&
              isCurrent(other)
            ) {
              markPossiblyStale(other);
              this.onChange(other.id);
            }
        }
      }
      this.onDone({
        mode: this.model.settings.mode,
        cells: wanted.size,
        failed: failed.size,
        automatic,
      });
      this.onStatus('Ready');
    } catch (error) {
      if (isCurrentBatch()) {
        if (this.current) {
          recordFailure(this.current, error.message);
          this.onChange(this.current.id);
        }
        this.onStatus(error.message);
      }
    } finally {
      if (isCurrentBatch()) {
        this.clearLimit();
        this.current = null;
        this.busy = false;
        this.automatic = false;
      }
    }
  }
  running() {
    markRunning(this.current);
    this.onChange(this.current.id);
    if (this.automatic) {
      this.started = Date.now();
      this.limit = this.timers.setTimeout(
        () =>
          this.stop(
            `Stopped after ${AUTOMATIC_LIMIT_MS / 1000} s of automatic execution. Use Run all for an unlimited manual run.`,
          ),
        Math.max(1, AUTOMATIC_LIMIT_MS - this.elapsed),
      );
    }
  }
  clearLimit() {
    if (this.started) {
      this.elapsed += Date.now() - this.started;
      this.started = null;
    }
    this.timers.clearTimeout(this.limit);
  }
  stop(reason = 'Kernel restarted — outputs are from the previous kernel.') {
    this.batch.advance();
    this.timers.clearTimeout(this.debounce);
    this.clearLimit();
    this.kernel.kill(reason);
    this.busy = false;
    this.current = null;
    this.previousDefs.clear();
    for (const cell of this.model.cells)
      if (isCode(cell.kind)) {
        markKernelGone(cell, this.model.settings.mode);
        this.onChange(cell.id);
      }
    this.onStatus(reason);
  }
  async widget(owner) {
    await this.analyze();
    if (this.model.settings.mode === 'reactive')
      await this.run({ids: [owner], descendantsOnly: true, analyzed: true});
  }
}

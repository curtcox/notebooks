/**
 * The open notebook with its kernel, and everything that may happen to them. It has no page and no
 * kit, so the interface listens to its events instead of being called:
 *
 * - `changed` {id}: the document changed; `id` names the cell when only its source did.
 * - `structure` {id}: cells came, went, moved or changed kind; `id` is the cell to select.
 * - `opening`: another notebook is about to replace this one.
 * - `opened` {imported}: it has; `imported` is the importer's result, with its report.
 * - `accepted`: an AI proposal replaced the source.
 * - `settings`: mode, Auto-run or program input changed other than through their controls.
 * - `cell` id: a cell's status or outputs changed.
 * - `ran` facts: a batch finished. `settled`: a requested run and what it triggered finished.
 * - `status` text, `failed` {error, doing}: something to tell the reader.
 */
import {Epoch} from './epoch.js';
import {importNotebook} from './formats/formats.js';
import {Scheduler} from './kernels/scheduler.js';
import {applyOutput, needsRun} from './model/cell-state.js';
import {Notebook} from './model/notebook.js';

export class Session {
  #listeners = new Map();
  #opening = new Epoch();
  #saved = null;

  constructor({doc, createKernel}) {
    this.model = new Notebook(doc);
    this.kernel = createKernel({onEvent: event => this.#kernelEvent(event)});
    this.scheduler = new Scheduler({
      model: this.model,
      kernel: this.kernel,
      onChange: id => this.#emit('cell', id),
      onStatus: text => this.#emit('status', text),
      onDone: facts => this.#emit('ran', facts),
    });
  }
  on(type, listener) {
    if (!this.#listeners.has(type)) this.#listeners.set(type, []);
    this.#listeners.get(type).push(listener);
  }
  #emit(type, detail) {
    for (const listener of this.#listeners.get(type) ?? []) listener(detail);
  }

  snapshot() {
    return this.model.snapshot();
  }
  fingerprint() {
    return JSON.stringify(this.snapshot());
  }
  /** Remember that the document, as it was then, is stored under a content id. */
  markSaved(cid, fingerprint = this.fingerprint()) {
    this.#saved = {cid, fingerprint};
  }
  /** The content id of exactly this document, if it has been saved. */
  get savedCid() {
    return this.#saved?.fingerprint === this.fingerprint() ? this.#saved.cid : null;
  }

  /** Every edit ends here. `run: false` leaves dependents stale even when Auto-run is on. */
  changed(id, {run = true} = {}) {
    this.#opening.advance();
    this.#saved = null;
    this.#emit('changed', {id});
    this.scheduler.edit(id, {auto: run});
  }
  restructured(id, options) {
    this.#emit('structure', {id});
    this.changed(undefined, options);
  }
  setSource(source) {
    this.model.editSource(source);
    this.restructured();
  }
  appendCell(kind) {
    const cell = this.model.insert(this.model.cells.length, kind);
    this.restructured(cell.id);
    return cell;
  }
  undo() {
    this.model.undo();
    this.restructured();
  }
  updateSettings(changes) {
    this.model.updateSettings(changes);
    this.changed(undefined, {run: false});
  }
  /** The namespace belongs to the mode it was built in, so a mode change restarts the kernel. */
  setMode(mode) {
    this.scheduler.stop();
    this.model.setMode(mode);
    this.#emit('settings');
    this.restructured(undefined, {run: false});
  }
  /** For a link that asks not to run; not an edit, so the draft and address stay as they are. */
  holdAutorun() {
    this.model.updateSettings({autorun: false});
    this.#emit('settings');
  }
  /** Take a reviewed AI proposal. It never runs by itself. */
  accept(doc) {
    this.model.saveUndo();
    this.scheduler.stop('AI change accepted — use Run to execute.');
    this.model.editSource(doc.src);
    this.model.updateSettings(doc.notebook);
    this.#emit('accepted');
    this.#emit('settings');
    this.restructured(undefined, {run: false});
  }

  open(doc, imported) {
    this.scheduler.stop('Notebook opened — kernel restarted.');
    this.#emit('opening');
    this.#opening.advance();
    this.model.load(doc, imported);
    this.#saved = null;
    this.#emit('opened', {imported});
  }
  /** Tells whether the notebook is still the one, unedited, that is open now. */
  openingToken() {
    return this.#opening.token();
  }
  /** Read a file in any format and open it; false when something newer happened meanwhile. */
  async importText(text) {
    const isCurrent = this.#opening.advance();
    this.#emit('status', 'Reading notebook…');
    const imported = await importNotebook(text, {kernel: this.kernel});
    if (!isCurrent()) {
      this.#emit('status', 'Import cancelled because the notebook changed.');
      return false;
    }
    this.open(imported.doc, imported);
    return true;
  }

  async run(options) {
    await this.scheduler.run(options);
    await this.#settle();
    this.#emit('settled');
  }
  runStale() {
    return this.run({ids: this.model.cells.filter(needsRun).map(cell => cell.id)});
  }
  stop() {
    this.scheduler.stop();
  }
  restartAndRun() {
    this.stop();
    return this.run();
  }
  async changeWidget(widgetId, value, generation) {
    try {
      if (generation !== this.kernel.life.number)
        throw Error('Widget belongs to a previous kernel. Run its cell again.');
      if (this.scheduler.busy) {
        this.#emit('status', 'Wait for the current batch or use Stop.');
        return;
      }
      await this.scheduler.widget(await this.kernel.widget(widgetId, value));
      await this.#settle();
    } catch (error) {
      this.#emit('status', error.message);
    }
  }
  /** Rerun what reads the marimo states that cells have set. */
  async #settle() {
    const owners = [...this.scheduler.stateEvents];
    this.scheduler.stateEvents.clear();
    for (const owner of owners) await this.scheduler.widget(owner);
  }
  #kernelEvent(event) {
    if (event.type === 'status') this.#emit('status', event.text);
    else if (event.type === 'running') this.scheduler.running();
    else if (event.type === 'fatal')
      this.#emit('failed', {error: Error(event.error), doing: 'Starting Python'});
    else if (event.type === 'output') {
      const output = {...event.output, kernelGeneration: event.generation};
      if (output.output_type === 'state_change') this.scheduler.stateEvents.add(output.owner);
      else
        for (const cell of new Set(applyOutput(this.model.cells, event.id, output)))
          this.#emit('cell', cell.id);
    }
  }
}

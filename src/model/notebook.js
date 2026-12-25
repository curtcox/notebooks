import {Epoch} from '../epoch.js';
import {KINDS} from './cell-kinds.js';
import {markStale} from './cell-state.js';
import {parse, serialize, cell} from './notebook-markdown.js';
import {MAX_DOCUMENT_BYTES, mebibytes} from '../policy.js';
function normalizeSettings(settings) {
  const mode = settings.mode ?? 'reactive';
  if (!['reactive', 'linear'].includes(mode)) throw Error('Mode must be reactive or linear.');
  if (settings.stdin != null && typeof settings.stdin !== 'string')
    throw Error('Program input must be text.');
  if (settings.autorun != null && typeof settings.autorun !== 'boolean')
    throw Error('Auto-run must be true or false.');
  return {mode, autorun: settings.autorun ?? mode === 'reactive', stdin: settings.stdin ?? ''};
}
export function normalize(value) {
  if (typeof value?.src !== 'string') throw Error('Notebook source must be text.');
  const doc = {src: value.src, notebook: normalizeSettings(value.notebook ?? {})};
  if (new TextEncoder().encode(JSON.stringify(doc)).length > MAX_DOCUMENT_BYTES)
    throw Error(`Notebook exceeds the ${mebibytes(MAX_DOCUMENT_BYTES)} limit.`);
  return doc;
}
export class Notebook {
  constructor(doc = {src: ''}) {
    this.changes = new Epoch();
    this.undoStack = [];
    this.load(doc);
  }
  /** Open a document. An importer also passes what the source text cannot hold. */
  load(doc, {cells, metadata = {}, frontMatter} = {}) {
    this.undoStack = [];
    const normalized = normalize(doc);
    Object.assign(this, parse(normalized.src), {settings: normalized.notebook, metadata});
    if (cells) this.cells = cells;
    if (frontMatter !== undefined) this.frontMatter = frontMatter;
    this.changes.advance();
  }
  find(id) {
    return this.cells.find(item => item.id === id);
  }
  /** Change settings that leave the cells and their graph alone. */
  updateSettings(changes) {
    this.settings = normalizeSettings({...this.settings, ...changes});
  }
  /** Reactive notebooks start with Auto-run on, linear ones with it off. */
  setMode(mode) {
    this.updateSettings({mode, autorun: mode === 'reactive'});
    this.changes.advance();
  }
  snapshot() {
    return normalize({src: serialize(this), notebook: {...this.settings}});
  }
  editSource(source) {
    Object.assign(this, parse(source, this.cells));
    this.changes.advance();
  }
  saveUndo() {
    this.undoStack.push({cells: structuredClone(this.cells), frontMatter: this.frontMatter});
    if (this.undoStack.length > 100) this.undoStack.shift();
  }
  undo() {
    const previous = this.undoStack.pop();
    if (previous) {
      Object.assign(this, previous);
      this.changes.advance();
    }
  }
  insert(index, kind = 'python') {
    this.saveUndo();
    const next = cell(kind);
    this.cells.splice(index, 0, next);
    this.changes.advance();
    return next;
  }
  remove(id) {
    this.saveUndo();
    this.cells = this.cells.filter(item => item.id !== id);
    this.changes.advance();
  }
  move(id, delta) {
    const i = this.cells.findIndex(item => item.id === id),
      j = Math.max(0, Math.min(this.cells.length - 1, i + delta));
    if (i < 0 || i === j) return;
    this.saveUndo();
    const [item] = this.cells.splice(i, 1);
    this.cells.splice(j, 0, item);
    this.changes.advance();
  }
  duplicate(id) {
    const i = this.cells.findIndex(item => item.id === id);
    if (i < 0) return;
    this.saveUndo();
    const item = this.cells[i],
      copy = cell(item.kind, item.source, {...item.options});
    delete copy.options.id;
    copy.id = cell().id;
    this.cells.splice(i + 1, 0, copy);
    this.changes.advance();
    return copy;
  }
  setKind(id, kind) {
    if (!KINDS.includes(kind)) throw Error('Unknown cell kind.');
    this.saveUndo();
    const item = this.find(id);
    item.kind = kind;
    item.outputs = [];
    markStale(item);
    this.changes.advance();
  }
  editCell(id, source) {
    const item = this.find(id);
    item.source = source;
    markStale(item);
    this.changes.advance();
  }
  toggleOption(id, option) {
    const {options} = this.find(id);
    options[option] = !options[option];
    this.changes.advance();
  }
  /** Write the id into the source, so that a link to the cell survives sharing. */
  keepId(id) {
    this.find(id).options.id = id;
  }
  clearOutputs(id) {
    this.find(id).outputs = [];
  }
}

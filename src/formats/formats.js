/**
 * Every file format, stated once, in the order the download dialog offers them. Sniffing, import,
 * export, the dialog and the file picker all read this table.
 *
 * - `sniff(source, json)`: whether a file is in this format; `json` is its parsed value, if it is JSON.
 * - `import(source, {kernel})`: cells, settings and a report. `importNotebook` owns the auto-run rule.
 * - `export(model, {kernel, outputs})`: source and a report.
 */
import {normalize} from '../model/notebook.js';
import {serialize} from '../model/notebook-markdown.js';
import {importIpynb, exportIpynb} from './ipynb.js';
import {importPercent, exportPercent} from './percent.js';
import {importQuarto, exportQuarto} from './quarto-myst.js';
import {importMarimo, exportMarimo} from './marimo.js';
import {report} from './report.js';

const FORMATS = {
  ipynb: {
    label: 'Jupyter .ipynb',
    extension: 'ipynb',
    sniff: (source, json) => json?.nbformat !== undefined,
    import: importIpynb,
    export: exportIpynb,
  },
  quarto: {
    label: 'Quarto .qmd',
    extension: 'qmd',
    sniff: () => true,
    import: importQuarto,
    export: exportQuarto,
  },
  myst: {
    label: 'MyST .md',
    extension: 'md',
    sniff: source => /^`{3,}\{code-cell\}/m.test(source),
    import: source => importQuarto(source, {myst: true}),
    export: model => exportQuarto(model, {myst: true}),
  },
  percent: {
    label: 'Jupytext percent .py',
    extension: 'py',
    sniff: source => /^# %%(?:\s|$)/m.test(source),
    import: importPercent,
    export: exportPercent,
  },
  marimo: {
    label: 'marimo .py',
    extension: 'py',
    sniff: source =>
      /^\s*import marimo\b/m.test(source) &&
      /^@app\.(cell|function|class_definition)/m.test(source),
    import: importMarimo,
    export: exportMarimo,
  },
  // The kit's own document envelope, as saved by HashBin. Downloads never use it.
  document: {
    extension: 'json',
    sniff: (source, json) => json?.format === 'hashbin-diagram',
    import: importEnvelope,
  },
};
/** Most specific first: a marimo file may contain percent markers, and any text is Markdown. */
const SNIFF_ORDER = ['ipynb', 'document', 'marimo', 'percent', 'myst', 'quarto'];

/** What the download dialog offers. */
export const EXPORTS = Object.entries(FORMATS)
  .filter(([, format]) => format.export)
  .map(([id, {label}]) => ({id, label}));
/** The file picker's `accept` list. */
export const ACCEPT = [...new Set(Object.values(FORMATS).map(f => `.${f.extension}`))].join(',');

function importEnvelope(source) {
  const value = JSON.parse(source);
  if (value.version !== 1 || value.type !== 'notebook')
    throw Error('Unsupported document type/version.');
  return {
    doc: normalize(value),
    report: {...report('Notebook envelope'), kept: ['Source and settings.']},
  };
}
export function sniff(source) {
  let json;
  try {
    json = JSON.parse(source);
  } catch {
    // Not JSON; the text formats decide.
  }
  return SNIFF_ORDER.find(id => FORMATS[id].sniff(source, json));
}
export async function importNotebook(source, {kernel} = {}) {
  const result = await FORMATS[sniff(source)].import(source, {kernel});
  const doc = result.doc ?? normalize({src: serialize(result), notebook: result.settings});
  // The one place that keeps imported code from running by itself, whatever the file asked for.
  doc.notebook.autorun = false;
  result.report.converted.push('Auto-run off for imported code.');
  return {...result, doc};
}
export async function exportNotebook(model, id, options = {}) {
  const format = FORMATS[id];
  return {...(await format.export(model, options)), extension: format.extension};
}

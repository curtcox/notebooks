import {cell} from '../model/notebook-markdown.js';
import {report} from './report.js';
export async function importMarimo(source, kernel) {
  if (!kernel) throw Error('The Python parser is required to read marimo files.');
  const parsed = await kernel.request('parse-marimo', {source}),
    r = report('marimo .py');
  r.kept.push('Cell source and function names.');
  r.converted.push(...parsed.converted, 'Imported with Auto-run off.');
  r.dropped.push(...parsed.dropped);
  return {
    cells: parsed.cells.map(c => cell(c.kind, c.source, c.options)),
    frontMatter: '',
    settings: {mode: 'reactive', autorun: false, stdin: ''},
    report: r,
  };
}
export async function exportMarimo(model, kernel) {
  if (!kernel) throw Error('The Python analyzer is required to export marimo.');
  const result = await kernel.request('export-marimo', {cells: model.cells}),
    r = report('marimo .py');
  r.kept.push('Python source and reactive dependencies.');
  r.converted.push(...result.converted);
  r.dropped.push(...result.dropped);
  if (model.cells.some(c => c.outputs?.length)) r.dropped.push('Outputs.');
  if (model.frontMatter || Object.keys(model.metadata ?? {}).length)
    r.dropped.push('Notebook metadata.');
  return {source: result.source, report: r, extension: 'py'};
}

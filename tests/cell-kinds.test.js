import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KINDS,
  CELL_KINDS,
  canRun,
  isCode,
  kindForKernelspec,
  nativeKind,
  splitMagic,
} from '../src/model/cell-kinds.js';
import {cell} from '../src/model/notebook-markdown.js';
import {exportIpynb, importIpynb} from '../src/formats/ipynb.js';

test('the kind table keeps R as code that never runs, by owner decision', () => {
  assert.deepEqual(KINDS, ['python', 'markdown', 'sql', 'r', 'raw']);
  assert.deepEqual(KINDS.filter(isCode), ['python', 'sql', 'r']);
  assert.deepEqual(KINDS.filter(canRun), ['python', 'sql']);
  assert.match(CELL_KINDS.r.disabled, /disabled/);
});

test('cell magics name a kind only as a whole word', () => {
  assert.deepEqual(splitMagic('%%sql totals\nselect 1'), {
    kind: 'sql',
    args: 'totals',
    source: 'select 1',
  });
  assert.deepEqual(splitMagic('%%R\nx <- 1'), {kind: 'r', args: '', source: 'x <- 1'});
  for (const source of ['%%Rscript\nx', '%%time\nx', 'x = 1\n%%sql', ''])
    assert.equal(splitMagic(source), null);
});

test('Jupyter kernels map to a kind and back', () => {
  assert.equal(kindForKernelspec({name: 'ir', language: 'R'}), 'r');
  assert.equal(kindForKernelspec({name: 'ir'}), 'r');
  assert.equal(kindForKernelspec({name: 'julia', language: 'julia'}), 'python');
  assert.equal(kindForKernelspec(undefined), 'python');
  const cells = kinds => kinds.map(kind => ({kind}));
  assert.equal(nativeKind(cells(['markdown', 'r', 'r'])), 'r');
  assert.equal(nativeKind(cells(['r', 'python'])), 'python');
  assert.equal(nativeKind(cells(['sql'])), 'python');
  assert.equal(nativeKind([]), 'python');
});

test('ipynb uses the R kernel for R notebooks and %%R in mixed ones', () => {
  const model = cells => ({cells, metadata: {}, settings: {mode: 'linear'}, frontMatter: ''});
  const alone = JSON.parse(exportIpynb(model([cell('r', 'x <- 1')])).source);
  assert.equal(alone.metadata.kernelspec.name, 'ir');
  assert.equal(alone.metadata.language_info.name, 'R');
  assert.equal(alone.cells[0].source, 'x <- 1');
  assert.equal(importIpynb(alone).cells[0].kind, 'r');
  const mixed = JSON.parse(
    exportIpynb(model([cell('r', 'x <- 1'), cell('sql', 'select 1', {output: 't'})])).source,
  );
  assert.equal(mixed.metadata.kernelspec.name, 'python3');
  assert.deepEqual(
    mixed.cells.map(c => c.source),
    ['%%R\nx <- 1', '%%sql t\nselect 1'],
  );
  assert.deepEqual(
    importIpynb(mixed).cells.map(c => c.kind),
    ['r', 'sql'],
  );
});

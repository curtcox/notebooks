import test from 'node:test';
import assert from 'node:assert/strict';
import {Notebook} from '../src/model/notebook.js';
import {importNotebook, sniff, exportNotebook} from '../src/formats/sniff.js';
import {importIpynb, exportIpynb} from '../src/formats/ipynb.js';
import {importPercent, exportPercent} from '../src/formats/percent.js';
import {importQuarto, exportQuarto} from '../src/formats/quarto-myst.js';
const fixture = {
  nbformat: 4,
  nbformat_minor: 5,
  metadata: {
    custom: {keep: true},
    kernelspec: {name: 'python3', language: 'python', display_name: 'Python 3'},
  },
  cells: [
    {
      id: 'abc',
      cell_type: 'code',
      source: ['x=1\n', 'x*2'],
      metadata: {custom: 42},
      outputs: [
        {
          output_type: 'execute_result',
          data: {'text/plain': ['2']},
          metadata: {},
          execution_count: 1,
        },
      ],
      execution_count: 1,
    },
    {
      id: 'md',
      cell_type: 'markdown',
      source: '![pixel](attachment:pixel.png)',
      metadata: {},
      attachments: {'pixel.png': {'image/png': 'AAAA'}},
    },
    {
      id: 'sql',
      cell_type: 'code',
      source: '%%sql\nselect 1',
      metadata: {},
      outputs: [],
      execution_count: null,
    },
  ],
};
test('ipynb preserves ids, unknown metadata, attachments and imported outputs', () => {
  const model = importIpynb(fixture);
  assert.equal(model.settings.autorun, false);
  assert.equal(model.cells[0].outputs[0].imported, true);
  assert.equal(model.cells[2].kind, 'sql');
  assert.ok(model.cells[1].source.includes('data:image/png;base64,AAAA'));
  const exported = JSON.parse(exportIpynb(model).source);
  assert.deepEqual(exported.metadata.custom, {keep: true});
  assert.equal(exported.cells[0].metadata.custom, 42);
  assert.equal(exported.cells[1].source, fixture.cells[1].source);
  assert.deepEqual(exported.cells[1].attachments, fixture.cells[1].attachments);
  assert.equal(exported.cells[0].id, 'abc');
});
test('rejects unsupported notebooks and strips oversized outputs', () => {
  assert.throws(() => importIpynb({nbformat: 3, cells: []}), /nbformat 4/);
  const large = structuredClone(fixture);
  large.cells[0].outputs[0].data['text/plain'] = 'x'.repeat(5 * 1024 * 1024);
  const imported = importIpynb(large);
  assert.equal(imported.cells[0].outputs.length, 0);
  assert.ok(imported.report.dropped[0].includes('5 MiB'));
});
test('sniffing and file imports never auto-run', async () => {
  for (const [src, format] of [
    [JSON.stringify(fixture), 'ipynb'],
    ['import marimo\n@app.cell\ndef _(): pass', 'marimo'],
    ['# %%\nx=1', 'percent'],
    ['```{code-cell} python\nx=1\n```', 'myst'],
    ['# Hello', 'quarto'],
  ])
    assert.equal(sniff(src), format);
  const imported = await importNotebook('# Hello');
  assert.equal(imported.doc.notebook.autorun, false);
});
test('percent supports markdown, raw, R and SQL and reports id loss', () => {
  const model = new Notebook({
    src: '# Hello\n\n```{r}\nx <- 1\n```\n\n```{sql}\nselect 1\n```\n\n```{raw}\nraw stuff\n```\n',
  });
  const exported = exportPercent(model),
    imported = importPercent(exported.source);
  assert.deepEqual(
    imported.cells.map(c => c.kind),
    ['markdown', 'r', 'sql', 'raw'],
  );
  assert.equal(imported.cells[0].source, '# Hello');
  assert.ok(exported.report.dropped.some(t => t.includes('ids')));
});
test('Quarto and MyST preserve options, front matter and mode', () => {
  const model = new Notebook({
    src: '---\ntitle: Test\ncustom: keep\n---\n\n```{python}\n#| disabled: true\nx=1\n```\n',
    notebook: {mode: 'linear'},
  });
  for (const myst of [false, true]) {
    const exported = exportQuarto(model, {myst}),
      imported = importQuarto(exported.source, {myst});
    assert.equal(imported.settings.mode, 'linear');
    assert.equal(imported.cells[0].options.disabled, true);
    assert.ok(imported.frontMatter.includes('custom: keep'));
  }
});
test('editing an attachment cell preserves the edit and SQL magic output names round trip', () => {
  const model = importIpynb(fixture);
  model.cells[1].source += '\n\nEdited paragraph';
  const result = JSON.parse(exportIpynb(model).source);
  assert.ok(result.cells[1].source.endsWith('Edited paragraph'));
  assert.ok(result.cells[1].source.includes('attachment:pixel.png'));
  const value = structuredClone(fixture);
  value.cells[2].source = '%%sql totals\nselect 1';
  assert.equal(importIpynb(value).cells[2].options.output, 'totals');
});

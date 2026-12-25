import test from 'node:test';
import assert from 'node:assert/strict';
import {parse, serialize, cell} from '../src/model/notebook-markdown.js';
import {Notebook, normalize} from '../src/model/notebook.js';
import {urlState} from '../src/fragment-config.mjs';
const shape = model => ({
  frontMatter: model.frontMatter,
  cells: model.cells.map(({kind, source, options}) => ({kind, source, options})),
});
test('Markdown fences, options, front matter and adjacent cells round trip', () => {
  const src =
    '---\ntitle: Hi\nunknown: keep\n---\n\n# Hi\n\n<!-- cell -->\n\nSecond\n\n```{python}\n#| id: "abc"\n#| arbitrary: [1,2]\nx = 3\n```\n\n```python\nnot executed\n```\n';
  const model = parse(src);
  assert.equal(model.cells.length, 4);
  assert.equal(model.cells[2].id, 'abc');
  assert.deepEqual(shape(parse(serialize(model))), shape(model));
});
test('incomplete fences and display fences stay Markdown', () => {
  for (const src of ['```{python}\nx=1', '````text\n```{python}\nx=1\n```\n````'])
    assert.equal(parse(src).cells[0].kind, 'markdown');
});
test('generated code fence is safe around embedded backticks', () => {
  const model = {cells: [cell('python', 'print("```")\n# ````')], frontMatter: ''};
  assert.deepEqual(shape(parse(serialize(model))), shape(model));
});
test('round-trip property for code, Markdown and unknown options', () => {
  let seed = 57;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let i = 0; i < 150; i++) {
    const cells = Array.from({length: 1 + Math.floor(rand() * 10)}, () => {
      const kind = ['python', 'r', 'sql', 'raw', 'markdown'][Math.floor(rand() * 5)];
      return cell(
        kind,
        `text ${rand()}\n${kind === 'markdown' ? 'paragraph' : 'x = 1'}`,
        kind === 'markdown' ? {} : {custom: rand() < 0.5},
      );
    });
    const model = {frontMatter: '', cells};
    assert.deepEqual(shape(parse(serialize(model))), shape(model));
  }
});
test('identity survives source edits and structural undo', () => {
  const n = new Notebook({src: '```{python}\nx=1\n```\n'}),
    id = n.cells[0].id;
  n.editSource('```{python}\nx=2\n```\n');
  assert.equal(n.cells[0].id, id);
  n.insert(1);
  n.remove(id);
  n.undo();
  assert.equal(n.cells[0].id, id);
});
test('normalize and URL preserve settings without outputs', () => {
  const doc = normalize({src: 'hello', notebook: {mode: 'linear', stdin: 'abc', autorun: false}});
  const href = urlState.build(doc, {
    url: 'https://notebook.hashbin.page/?example=x',
    run: false,
  }).href;
  assert.deepEqual(urlState.parse(href).doc, doc);
  assert.equal(urlState.parse(href).run, false);
  assert.throws(() => normalize({src: 'x', notebook: {mode: 'invalid'}}));
  assert.throws(() => normalize({src: 'x', notebook: {stdin: 2}}));
});

test('empty Markdown cells survive structural serialization', () => {
  for (const sources of [[''], ['', ''], ['hello', ''], ['', 'hello'], ['hello', '', 'end']]) {
    const model = {cells: sources.map(s => cell('markdown', s)), frontMatter: ''};
    assert.deepEqual(shape(parse(serialize(model))), shape(model));
  }
});

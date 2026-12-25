import test from 'node:test';
import assert from 'node:assert/strict';
import {Status, applyOutput, needsRun, recordResult} from '../src/model/cell-state.js';
import {cell} from '../src/model/notebook-markdown.js';
import {Notebook} from '../src/model/notebook.js';

const shown = (text, id) => ({
  output_type: 'display_data',
  data: {'text/plain': text},
  transient: {display_id: id},
});

test('outputs append, clear, and update every copy of a display', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(id => cell('python', '', {id}));
  const cells = [a, b, c];
  assert.deepEqual(applyOutput(cells, 'a', shown('1', 'd')), [a]);
  applyOutput(cells, 'b', {...shown('1', 'd'), output_type: 'execute_result'});
  const update = {...shown('2', 'd'), output_type: 'update_display_data'};
  assert.deepEqual(new Set(applyOutput(cells, 'c', update)), new Set([a, b, c]));
  assert.equal(a.outputs[0].data['text/plain'], '2');
  assert.equal(b.outputs[0].output_type, 'execute_result');
  assert.equal(b.outputs[0].data['text/plain'], '2');
  applyOutput(cells, 'a', {output_type: 'clear_output'});
  assert.deepEqual(a.outputs, []);
  assert.deepEqual(applyOutput(cells, 'gone', shown('3')), []);
});
test('a stopped or failed cell holds back its dependents', () => {
  const item = cell('python');
  assert.equal(recordResult(item, {ok: true, executionCount: 1}), true);
  assert.equal(item.status, Status.OK);
  assert.equal(needsRun(item), false);
  assert.equal(recordResult(item, {ok: true, stopped: true}), false);
  assert.equal(item.status, Status.STOPPED);
  assert.equal(recordResult(item, {ok: false, error: 'bad'}), false);
  assert.equal(item.error, 'bad');
  assert.equal(needsRun(item), true);
});
test('settings are validated on every change, and only a mode change alters the graph', () => {
  const model = new Notebook({src: '```{python}\nx = 1\n```\n'});
  const {revision} = model;
  model.updateSettings({stdin: 'abc'});
  assert.deepEqual(model.settings, {mode: 'reactive', autorun: true, stdin: 'abc'});
  assert.equal(model.revision, revision);
  assert.throws(() => model.updateSettings({mode: 'other'}), /Mode must be/);
  assert.throws(() => model.updateSettings({autorun: 'yes'}), /Auto-run/);
  model.setMode('linear');
  assert.deepEqual(model.settings, {mode: 'linear', autorun: false, stdin: 'abc'});
  assert.notEqual(model.revision, revision);
});
test('edits and options mark the model changed', () => {
  const model = new Notebook({src: '```{python}\nx = 1\n```\n'});
  const [item] = model.cells;
  recordResult(item, {ok: true});
  model.editCell(item.id, 'x = 2');
  assert.equal(item.status, Status.STALE);
  assert.match(model.snapshot().src, /x = 2/);
  model.toggleOption(item.id, 'disabled');
  assert.match(model.snapshot().src, /disabled: true/);
  model.keepId(item.id);
  assert.match(model.snapshot().src, new RegExp(`id: "${item.id}"`));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Epoch} from '../src/epoch.js';
import {Session} from '../src/session.js';

const python = source => '```{python}\n' + source + '\n```\n';
/** A session whose kernel answers at once and records what ran. */
function start(src = python('x = 1')) {
  const events = [];
  const ran = [];
  let send;
  const kernel = {
    life: new Epoch(),
    kill: () => kernel.life.advance(),
    analyze: async cells => cells.map(() => ({defs: [], refs: [], deletes: []})),
    resetInput: async () => {},
    deleteNames: async () => {},
    run: async cell => {
      ran.push(cell.source);
      send({type: 'running', id: cell.id});
      return {ok: true, executionCount: ran.length};
    },
    widget: async () => session.model.cells[0].id,
  };
  const session = new Session({
    doc: {src, notebook: {mode: 'linear'}},
    createKernel: ({onEvent}) => {
      send = onEvent;
      return kernel;
    },
  });
  for (const type of ['changed', 'structure', 'opened', 'accepted', 'settled', 'failed', 'status'])
    session.on(type, detail => events.push([type, detail]));
  const heard = type => events.filter(([name]) => name === type).map(([, detail]) => detail);
  return {session, kernel, ran, heard, send: event => send(event)};
}

test('a content id is only offered for exactly the document that was saved', () => {
  const {session} = start();
  assert.equal(session.savedCid, null);
  session.markSaved('cid-1');
  assert.equal(session.savedCid, 'cid-1');
  session.setSource(python('x = 2'));
  assert.equal(session.savedCid, null);
  // The save finished after another edit.
  session.markSaved('cid-2', 'an older fingerprint');
  assert.equal(session.savedCid, null);
  session.stop();
});
test('an import that an edit overtook is dropped', async () => {
  const {session, heard} = start();
  const slow = session.importText('# Imported');
  session.updateSettings({stdin: 'typed meanwhile'});
  assert.equal(await slow, false);
  assert.deepEqual(heard('opened'), []);
  assert.ok(heard('status').includes('Import cancelled because the notebook changed.'));
  session.stop();
});
test('of two imports the later one opens', async () => {
  const {session, heard} = start();
  assert.deepEqual(await Promise.all([session.importText('# A'), session.importText('# B')]), [
    false,
    true,
  ]);
  assert.equal(session.model.cells[0].source, '# B');
  assert.equal(session.model.settings.autorun, false);
  assert.equal(heard('opened').length, 1);
});
test('an accepted AI proposal replaces the notebook and runs nothing', async () => {
  const {session, ran, heard} = start();
  session.accept({src: python('y = 1'), notebook: {mode: 'reactive', autorun: true}});
  assert.equal(session.model.cells[0].source, 'y = 1');
  assert.equal(heard('accepted').length, 1);
  session.scheduler.timers.clearTimeout(session.scheduler.debounce);
  await session.scheduler.refresh(undefined, false);
  assert.deepEqual(ran, []);
  session.undo();
  assert.equal(session.model.cells[0].source, 'x = 1');
  session.stop();
});
test('kernel output reaches its cell, and widgets of a dead kernel are refused', async () => {
  const {session, kernel, heard, send} = start();
  const [cell] = session.model.cells;
  await session.run();
  assert.equal(cell.status, 'ok');
  assert.equal(heard('settled').length, 1);
  const generation = kernel.life.number;
  send({type: 'output', id: cell.id, generation, output: {output_type: 'stream', text: 'hi'}});
  assert.equal(cell.outputs[0].kernelGeneration, generation);
  session.stop();
  await session.changeWidget('widget:1', 2, generation);
  assert.match(heard('status').at(-1), /previous kernel/);
  send({type: 'fatal', error: 'no memory'});
  assert.equal(heard('failed')[0].error.message, 'no memory');
});

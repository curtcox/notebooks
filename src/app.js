/** Puts the app together: the session, its views, and the page's controls. */
import {handleAiCallback} from './ai.mjs';
import {examples} from './examples.js';
import {showReport} from './formats/report.js';
import {kit, config} from './fragment-config.mjs';
import {PythonClient} from './kernels/python-client.js';
import {isRendered} from './model/cell-kinds.js';
import {createRouter} from './router.js';
import {Session} from './session.js';
import {mountSharing} from './sharing.js';
import {createAsk} from './ui/ask.js';
import {CellList} from './ui/cell-list.js';
import {
  appendReferences,
  createAddCellDialog,
  createDownloadDialog,
  createShortcutsDialog,
} from './ui/dialogs.js';
import {$, el} from './ui/dom.js';
import {mountOffline} from './ui/offline-controls.js';
import {mountOpening} from './ui/open-files.js';
import {renderOutline} from './ui/outline.js';
import {mountSettings} from './ui/settings-bar.js';
import {createSourcePane} from './ui/source-pane.js';
import {renderWidget} from './ui/widgets.js';

const status = text => {
  $('status').textContent = text;
};
const failed = (error, doing) => kit.showFailure($('status'), error, {doing});

const session = new Session({
  doc: {src: examples[0].src},
  createKernel: options => new PythonClient(options),
});
const {model} = session;

/** Markdown has nothing to run, so running it ends editing. */
async function runCell(id, options) {
  const cell = model.find(id);
  if (cell && isRendered(cell.kind)) cells.finishEdit(id);
  else await session.run(options ?? {ids: id ? [id] : null});
}
const cells = new CellList({
  container: $('cells'),
  model,
  onEdit: (id, options) => session.changed(id, options),
  onStructure: (id, options) => session.restructured(id, options),
  onRun: runCell,
  onAsk: cell => ask.open(cell),
  onWidget: (container, spec, generation) =>
    renderWidget(container, spec, (id, value) => session.changeWidget(id, value, generation)),
});

const shell = kit.createShell({
  config: {
    ...config,
    docs: new URL('docs/', location.href).href,
    gallery: new URL('gallery.html', location.href).href,
  },
  actions: [
    {id: 'run', label: '▶ Run', primary: true, onClick: () => runCell(cells.selected)},
    {id: 'run-all', label: 'Run all', primary: true, onClick: () => session.run()},
    {id: 'stop', label: 'Stop', primary: true, onClick: () => session.stop()},
    {id: 'restart', label: 'Restart', extra: true, onClick: () => session.stop()},
    {id: 'run-stale', label: 'Run stale', extra: true, onClick: () => session.runStale()},
    {
      id: 'restart-run',
      label: 'Restart and run all',
      extra: true,
      onClick: () => session.restartAndRun(),
    },
    {id: 'add-cell', label: '+ Cell', primary: true, onClick: () => addCell.open()},
    {id: 'open', label: 'Open', extra: true, onClick: () => opening.chooseFile()},
    {id: 'open-url', label: 'Open from URL', extra: true, onClick: () => opening.openUrlDialog()},
    {id: 'download', label: 'Download', extra: true, onClick: () => download.open()},
    {id: 'share-open', label: 'Share', primary: true, onClick: () => sharing.openShare()},
    {id: 'qr-open', label: 'QR', primary: true, onClick: () => sharing.openQr()},
    {id: 'source-toggle', label: 'Source', extra: true, onClick: () => source.toggle()},
    {id: 'ask-open', label: 'Ask', extra: true, onClick: () => ask.open()},
    {id: 'undo', label: 'Undo structure', extra: true, onClick: () => session.undo()},
    {id: 'shortcuts', label: 'Keyboard shortcuts', extra: true, onClick: () => shortcuts.open()},
  ],
});
shell.header.querySelector('.fk-brand').href = './';
// The kit's bar stays one slim line; the notebook's own controls have the row below it.
shell.header.after(el('div', {className: 'fk-compact action-bar'}, shell.toolbar));
$('run').classList.add('primary');
$('stop').disabled = true;

const showOutline = () => renderOutline(model, cells);
session.on('status', text => {
  status(text);
  // The scheduler reports before it settles into its new state.
  queueMicrotask(() => {
    $('stop').disabled = !session.scheduler.busy;
  });
});
session.on('failed', ({error, doing}) => failed(error, doing));
session.on('cell', id => cells.update(id));
session.on('structure', ({id}) => {
  cells.render();
  if (id) cells.select(id);
});
session.on('opened', ({imported}) => {
  if (imported) showReport($('report'), imported.report);
  cells.render();
  showOutline();
});
session.on('changed', ({id}) => {
  showOutline();
  if (id) cells.update(id);
});
session.on('settled', showOutline);
session.on('ran', facts => kit.recordStep('ran cells', facts));

mountSettings(session, shell.toolbar);
const source = createSourcePane(session);
const addCell = createAddCellDialog(session, cells);
$('append-cell').onclick = () => addCell.open();
const sharing = await mountSharing({session, shell, status, failed});
appendReferences(shell.drawer.body);
const opening = mountOpening({session, sharing, status});
const download = createDownloadDialog(session, failed);
const shortcuts = createShortcutsDialog();
const ask = createAsk({session, cells, container: shell.drawer.body, status, failed});
kit.mountMobileTabs({
  panels: [
    {label: 'Notebook', panel: $('notebook-pane')},
    {label: 'Outline', panel: $('outline-pane')},
    {label: 'Input', panel: $('input-pane')},
  ],
  container: $('workspace'),
  breakpoint: 761,
  onChange: index => {
    if (index === 2) $('input-details').open = true;
  },
});

const router = createRouter({session, sharing, cells, suggestUrl: opening.suggestUrl, failed});
let isAiCallback = false;
try {
  isAiCallback = handleAiCallback();
} catch (error) {
  isAiCallback = true;
  failed(error, 'Connecting an AI account');
}
if (!isAiCallback) await router.openLocation();
cells.render();
showOutline();
document.body.dataset.ready = 'true';
router.listen();
document.addEventListener('keydown', event => {
  const runs = event.key === 'Enter' && (event.ctrlKey || event.metaKey);
  if (!runs || event.defaultPrevented || event.target.closest('.ace_editor')) return;
  event.preventDefault();
  void runCell(cells.selected);
});
globalThis.NotebookOnline = {
  model,
  cells,
  scheduler: session.scheduler,
  run: runCell,
  snapshot: () => session.snapshot(),
  setSource: src => session.setSource(src),
};
mountOffline({shell, keepDraft: sharing.keepDraft, status, failed});

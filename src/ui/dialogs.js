import {kit} from '../fragment-config.mjs';
import {EXPORTS, exportNotebook} from '../formats/formats.js';
import {showReport} from '../formats/report.js';
import {CELL_KINDS, KINDS, disabledReason} from '../model/cell-kinds.js';
import {$, el} from './dom.js';

export function createDownloadDialog(session, failed) {
  const dialog = kit.createDialog('Download notebook', {id: 'download-dialog'});
  const include = el('input', {type: 'checkbox', checked: true, id: 'include-outputs'});
  dialog.body.append(el('label', {}, include, 'Include current outputs in .ipynb'));
  for (const {id, label} of EXPORTS) {
    const button = el('button', {id: 'download-' + id, textContent: label});
    button.onclick = async () => {
      button.disabled = true;
      try {
        const {source, extension, report} = await exportNotebook(session.model, id, {
          kernel: session.kernel,
          outputs: include.checked,
        });
        kit.download(
          new Blob([source], {type: 'text/plain;charset=utf-8'}),
          'notebook.' + extension,
        );
        showReport($('report'), report);
        kit.recordStep('downloaded', {format: id});
        dialog.dialog.close();
      } catch (error) {
        failed(error, 'Downloading');
      } finally {
        button.disabled = false;
      }
    };
    dialog.body.append(button);
  }
  return dialog;
}

export function createAddCellDialog(session, cells) {
  const dialog = kit.createDialog('Add a cell', {id: 'add-cell-dialog'});
  for (const kind of KINDS)
    dialog.body.append(
      el('button', {
        textContent: CELL_KINDS[kind].label + (disabledReason(kind) ? ' (execution disabled)' : ''),
        onclick: () => {
          const {id} = session.appendCell(kind);
          dialog.dialog.close();
          cells.edit(id);
        },
      }),
    );
  return dialog;
}

export function createShortcutsDialog() {
  const dialog = kit.createDialog('Keyboard shortcuts', {id: 'shortcuts-dialog'});
  dialog.body.append(
    el('p', {
      textContent: [
        'Enter: edit',
        'Escape: command mode / render Markdown',
        'Ctrl/Cmd+Enter: run cell',
        'Shift+Enter: run and advance',
        'Alt+Enter: run and insert',
        'A/B: insert above/below',
        'D D: delete',
        'M/Y: Markdown/Python',
        'Z: undo structure',
        '↑/↓: select cell.',
      ].join(' · '),
    }),
  );
  return dialog;
}

export function appendReferences(container) {
  for (const [name, href] of [
    ['Python docs', 'https://docs.python.org/3/'],
    ['Pyodide packages', 'https://pyodide.org/en/stable/usage/packages-in-pyodide.html'],
    ['R docs', 'https://cran.r-project.org/manuals.html'],
    ['DuckDB SQL', 'https://duckdb.org/docs/stable/sql/introduction'],
    ['marimo docs', 'https://docs.marimo.io/'],
    ['Jupyter docs', 'https://docs.jupyter.org/'],
  ])
    container.append(
      el('a', {
        textContent: `${name} ↗`,
        'aria-label': `${name.replace('docs', 'documentation')} ↗`,
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
      }),
    );
}

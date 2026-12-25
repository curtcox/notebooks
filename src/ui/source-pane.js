import {serialize} from '../model/notebook-markdown.js';
import {EDIT_DEBOUNCE_MS} from '../policy.js';
import {$} from './dom.js';
/** The whole notebook as one Markdown text, in place of its cells. */
export function createSourcePane(session) {
  let editor,
    shown = false,
    filling = false,
    timer;
  const cancel = () => clearTimeout(timer);
  const fill = () => {
    if (!editor) return;
    filling = true;
    editor.setValue(serialize(session.model), -1);
    filling = false;
  };
  const commit = () => session.setSource(editor.getValue());
  function mountEditor() {
    editor = ace.edit('source-editor');
    editor.session.setMode('ace/mode/markdown');
    editor.setOptions({showPrintMargin: false, useWorker: false, fontSize: 14});
    editor.on('change', () => {
      if (filling) return;
      cancel();
      timer = setTimeout(() => {
        if (shown) commit();
      }, EDIT_DEBOUNCE_MS);
    });
  }
  session.on('opening', cancel);
  session.on('opened', fill);
  session.on('accepted', fill);
  return {
    toggle() {
      shown = !shown;
      $('source-pane').hidden = !shown;
      $('cells').hidden = shown;
      $('append-cell').hidden = shown;
      if (shown) {
        if (!editor) mountEditor();
        fill();
        editor.focus();
      } else {
        cancel();
        commit();
      }
    },
  };
}

import {kit, urlState} from '../fragment-config.mjs';
import {ACCEPT} from '../formats/formats.js';
import {FETCH_LIMIT_MS, MAX_IMPORT_BYTES, mebibytes} from '../policy.js';
import {$, el} from './dom.js';
/** Opening notebooks from files, dropped files and URLs. Nothing opened this way runs by itself. */
export function mountOpening({session, sharing, status}) {
  async function importText(text) {
    if (!(await session.importText(text))) return;
    kit.recordStep('imported a notebook', {cells: session.model.cells.length});
    urlState.write(session.snapshot());
    void sharing.recordOpened({record: false});
    status('Imported. Auto-run is off; use Run all.');
  }
  async function openFile(file) {
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_BYTES)
        throw Error(
          `File exceeds the ${mebibytes(MAX_IMPORT_BYTES)} import limit. Export a smaller notebook first.`,
        );
      await importText(await file.text());
    } catch (error) {
      status(error.message);
    }
  }
  const picker = $('file-open');
  picker.accept = ACCEPT;
  picker.onchange = () => {
    void openFile(picker.files[0]);
    picker.value = '';
  };
  document.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
  document.addEventListener('drop', event => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    void openFile(event.dataTransfer.files[0]);
  });

  const dialog = kit.createDialog('Open from URL', {id: 'open-url-dialog'});
  const input = el('input', {
    type: 'url',
    id: 'open-url-input',
    placeholder: 'https://…/notebook.ipynb',
    'aria-label': 'Notebook URL',
  });
  const button = el('button', {textContent: 'Fetch notebook', id: 'fetch-notebook'});
  const message = el('p', {
    textContent: 'Only fetch URLs you trust. Code remains idle until you run it.',
  });
  dialog.body.append(input, button, message);
  button.onclick = async () => {
    try {
      const url = new URL(input.value);
      if (url.protocol !== 'https:' || url.username || url.password)
        throw Error('Enter an HTTPS URL without credentials.');
      button.disabled = true;
      message.textContent = 'Fetching…';
      const isCurrent = session.openingToken();
      const response = await fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(FETCH_LIMIT_MS),
      });
      if (!response.ok) throw Error(`Download failed (${response.status}).`);
      const text = kit.text(await kit.readResponse(response, MAX_IMPORT_BYTES));
      if (!isCurrent()) throw Error('Notebook changed during download. Fetch again to open it.');
      await importText(text);
      dialog.dialog.close();
    } catch (error) {
      message.textContent = error.message + ' The server must allow CORS.';
    } finally {
      button.disabled = false;
    }
  };
  return {
    chooseFile: () => picker.click(),
    openUrlDialog: () => dialog.open(),
    /** A link may name a notebook URL, but only the reader fetches it. */
    suggestUrl(url) {
      input.value = url;
      dialog.open();
      status('A link suggests a notebook URL. Click Fetch notebook to download it.');
    },
  };
}

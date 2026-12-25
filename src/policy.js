/**
 * Limits and pins the app promises, stated once. The sandbox worker cannot import this module, so
 * python-sandbox.js passes it WORKER_POLICY. `npm run check` compares the pin with package.json,
 * the page and the hashes of the downloaded files.
 */
const MIB = 1024 * 1024;

export const PYODIDE_VERSION = '314.0.7';
export const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

/** Largest notebook that can be edited and shared, and largest file that keeps its outputs. */
export const MAX_DOCUMENT_BYTES = 5 * MIB;
/** Largest file or download that can be opened. */
export const MAX_IMPORT_BYTES = 50 * MIB;
/** Largest text shown for one output. */
export const MAX_OUTPUT_CHARS = MIB;
/** Longest label, text or value of a widget. src/py/marimo refuses longer values too. */
export const MAX_WIDGET_CHARS = 65536;

/** Pause after an edit before dependents are analysed and, with Auto-run, run. */
export const EDIT_DEBOUNCE_MS = 750;
/** Running time an automatic batch may use, excluding package loading. */
export const AUTOMATIC_LIMIT_MS = 5000;
/** Time a temporary kernel may take to check an AI proposal. */
export const PROBE_LIMIT_MS = 30000;
/** Time a download from a URL may take. */
export const FETCH_LIMIT_MS = 30000;

export const mebibytes = bytes => `${bytes / MIB} MiB`;

const STREAM_LINES = 20000;
export const WORKER_POLICY = {
  runtime: PYODIDE_URL,
  streamBytes: MIB,
  streamLines: STREAM_LINES,
  streamLimit: `${mebibytes(MIB)} / ${STREAM_LINES.toLocaleString('en')} lines`,
  richChars: 12 * MIB,
};

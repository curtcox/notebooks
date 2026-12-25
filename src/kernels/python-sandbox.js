import {PYODIDE_URL, WORKER_POLICY} from '../policy.js';
let source;
export async function createPythonSandbox() {
  const {createSandbox} =
    await import('../../vendor/fragment-kit-v0.12.1/vendor/hashbin-sdk-v0.4.0.mjs');
  source ??= fetch(new URL('./python-worker.js', import.meta.url))
    .then(r => {
      if (!r.ok) throw Error('Python worker download failed.');
      return r.text();
    })
    .catch(error => {
      source = null;
      throw error;
    });
  const base = new URL('../', import.meta.url).href;
  return createSandbox({
    source: `const POLICY = ${JSON.stringify(WORKER_POLICY)};\n${await source}`,
    origin: 'opaque',
    base,
    proxy: [PYODIDE_URL, new URL('py/', base).href],
  });
}

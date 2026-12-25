import {examples} from './src/examples.js';
import {PYODIDE_VERSION} from './src/policy.js';
export default {
  examples,
  previewDirectory: 'gallery/previews',
  fingerprints: 'gallery/fingerprints.json',
  runtime: `pyodide-${PYODIDE_VERSION}`,
};

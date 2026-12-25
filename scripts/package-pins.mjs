import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {PYODIDE_URL} from '../src/policy.js';
export async function packagePins() {
  const bytes = await fs.readFile('node_modules/pyodide/pyodide-lock.json');
  const pins = JSON.parse(await fs.readFile('scripts/remote-hashes.json', 'utf8'));
  if (createHash('sha256').update(bytes).digest('hex') !== pins[PYODIDE_URL + 'pyodide-lock.json'])
    throw Error('Installed runtime lockfile does not match the pinned release.');
  const lock = JSON.parse(bytes),
    collect = names => {
      const result = {};
      const visit = name => {
        const p = lock.packages[name.toLowerCase().replace(/[-_.]+/g, '-')];
        if (!p) throw Error('Unknown pinned package: ' + name);
        const url = PYODIDE_URL + p.file_name;
        if (result[url]) return;
        result[url] = p.sha256;
        p.depends.forEach(visit);
      };
      names.forEach(visit);
      return result;
    };
  return {
    core: collect(['ipython']),
    optional: collect(['duckdb', 'pandas', 'polars', 'pyarrow', 'numpy', 'matplotlib', 'micropip']),
  };
}

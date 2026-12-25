/** Checks that need no browser: vendored files, pins, and generated files. Lint has its own scripts. */
import {execFile} from 'node:child_process';
import fs from 'node:fs/promises';
import {promisify} from 'node:util';
import {verifyManifest} from '../vendor/fragment-kit-v0.12.1/tools/vendor-sync.mjs';
import {generateOffline} from '../vendor/fragment-kit-v0.12.1/tools/offline-assets.mjs';
import {PYODIDE_URL, PYODIDE_VERSION} from '../src/policy.js';

/** Everything that names the Pyodide release has to name the one in src/policy.js. */
async function verifyRuntimePin() {
  const {devDependencies} = JSON.parse(await fs.readFile('package.json', 'utf8'));
  if (devDependencies.pyodide !== PYODIDE_VERSION)
    throw Error(`package.json has Pyodide ${devDependencies.pyodide}, not ${PYODIDE_VERSION}.`);
  const {remote} = JSON.parse(await fs.readFile('offline.config.json', 'utf8'));
  const hashes = JSON.parse(await fs.readFile('scripts/remote-hashes.json', 'utf8'));
  for (const url of [...Object.keys(remote), ...Object.keys(hashes)])
    if (url.includes('/pyodide/') && !url.startsWith(PYODIDE_URL))
      throw Error(`Pinned file is from another Pyodide release: ${url}`);
  for (const file of ['index.html', 'README.md', 'AGENTS.md', 'docs/python.md'])
    for (const [text, version] of (await fs.readFile(file, 'utf8')).matchAll(
      /Pyodide (\d+\.\d+\.\d+)/g,
    ))
      if (version !== PYODIDE_VERSION) throw Error(`${file} says ${text}, not ${PYODIDE_VERSION}.`);
}
async function verifyGenerated(script) {
  const {stdout} = await promisify(execFile)(process.execPath, [script, '--check']);
  process.stdout.write(stdout);
}
await Promise.all([
  verifyRuntimePin(),
  verifyManifest('vendor/fragment-kit-v0.12.1'),
  generateOffline('offline.config.json', true),
  ...['update-offline', 'render-docs', 'render-gallery'].map(name =>
    verifyGenerated(`scripts/${name}.mjs`),
  ),
]);
console.log('Vendor integrity, runtime pin, offline pins, docs and gallery verified.');

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {verifyManifest} from '../vendor/fragment-kit-v0.12.1/tools/vendor-sync.mjs';
import {parseSuite, validateReferences} from '../vendor/fragment-kit-v0.12.1/src/ai/index.js';
import {configureAiType} from '../src/ai.mjs';
import {config, savesToHashBin} from '../src/fragment-config.mjs';
test('immutable kit manifest and SDK bootstrap hash match the editor CSP', async () => {
  await verifyManifest('vendor/fragment-kit-v0.12.1');
  const {SANDBOX_BOOTSTRAP} =
    await import('../vendor/fragment-kit-v0.12.1/vendor/hashbin-sdk-v0.4.0.mjs');
  const sri = 'sha256-' + createHash('sha256').update(SANDBOX_BOOTSTRAP).digest('base64');
  const html = await fs.readFile('index.html', 'utf8');
  assert.ok(html.includes(sri));
  assert.ok(!html.includes("'unsafe-eval'"));
  assert.match(html, /name="hashbin-client-id" content="app_[0-9a-f-]{36}"/);
});
test('saving is offered only where HashBin accepts the registered return URL', () => {
  assert.equal(savesToHashBin(config.canonicalOrigin), true);
  assert.equal(savesToHashBin(config.recoveryOrigin), false);
  assert.equal(savesToHashBin(config.recoveryOrigin + 'index.html#code=1'), false);
});
test('AI corpus references validate and all changes preserve notebook settings', async () => {
  const type = configureAiType(),
    suite = parseSuite(await fs.readFile('ai-suite.json', 'utf8'), type);
  await validateReferences(suite, type);
  assert.equal(suite.cases.length, 6);
});
test('offline public manifest excludes Python bytecode and hidden build state', async () => {
  const source = await fs.readFile('offline-assets.js', 'utf8');
  const vm = await import('node:vm');
  const context = {};
  vm.runInNewContext(source, context);
  assert.ok(
    context.OfflineAssets.assets.every(
      asset =>
        !asset.includes('__pycache__') && !asset.endsWith('.pyc') && !asset.includes('/.git'),
    ),
  );
});

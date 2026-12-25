import {chromium, firefox, webkit, expect} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {examples} from '../../src/examples.js';
import {mockAiResponse} from '../../vendor/fragment-kit-v0.12.1/testing/fixtures/mock-ai.mjs';
const browser = await {chromium, firefox, webkit}[process.env.BROWSER ?? 'chromium'].launch({
  headless: true,
});
const page = await browser.newPage({viewport: {width: 1440, height: 950}, serviceWorkers: 'block'});
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const code = source => '```{python}\n' + source + '\n```\n';
const source = src => page.evaluate(src => NotebookOnline.setSource(src), src);
const run = () => page.evaluate(() => NotebookOnline.run());
const fromMore = async selector => {
  if (!(await page.locator('#fk-more-drawer').isVisible())) await page.locator('.fk-more').click();
  await page.locator(selector).click();
};
try {
  await fs.mkdir('test-results', {recursive: true});
  await page.goto('http://127.0.0.1:8000/?run=0');
  await page.waitForSelector('body[data-ready="true"]');
  assert.equal(await page.locator('.cell').count(), 4);
  await page.screenshot({path: 'test-results/desktop.png', fullPage: true});
  await page.locator('#add-cell').click();
  await page.locator('#add-cell-dialog').getByRole('button', {name: 'Python', exact: true}).click();
  assert.equal(await page.locator('.cell').count(), 5);
  await source('# Browser test\n\n' + code('x=2'));
  assert.equal(await page.locator('.cell').count(), 2);
  await page.locator('#share-open').click();
  await page.waitForSelector('#share-link');
  const href = await page.locator('#share-link').inputValue();
  assert.ok(href.includes('#v1.'));
  await page.keyboard.press('Escape');
  await page.locator('#qr-open').click();
  assert.ok(await page.locator('#qr-code svg').count());
  await page.keyboard.press('Escape');
  // All imports stay idle and Jupyter outputs are explicitly marked as imported.
  const notebook = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {},
    cells: [
      {
        cell_type: 'code',
        id: 'imported',
        source: '21*2',
        metadata: {},
        execution_count: 1,
        outputs: [
          {
            output_type: 'execute_result',
            data: {'text/plain': '42'},
            metadata: {},
            execution_count: 1,
          },
        ],
      },
    ],
  };
  await page.locator('#file-open').setInputFiles({
    name: 'example.ipynb',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(notebook)),
  });
  await expect(page.locator('.imported')).toBeVisible();
  assert.equal(await page.locator('#autorun').isChecked(), false);
  assert.equal(await page.evaluate(() => NotebookOnline.snapshot().notebook.mode), 'linear');
  await fromMore('#download');
  const pendingDownload = page.waitForEvent('download');
  await page.locator('#download-ipynb').click();
  const download = await pendingDownload;
  const saved = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
  assert.equal(saved.nbformat_minor, 5);
  assert.equal(saved.cells[0].outputs[0].data['text/plain'], '42');
  // Renderer regressions: malicious HTML remains in an empty-sandbox frame; sanitizer strips executable URLs.
  await source('<img src="x" onerror="window.__unsafe=1">');
  assert.equal(await page.locator('.cell-preview iframe').getAttribute('sandbox'), '');
  assert.equal(await page.evaluate(() => window.__unsafe), undefined);
  assert.equal(
    await page.evaluate(async () => {
      const {sanitize} = await import('./src/ui/markdown-view.js');
      const body = sanitize(
        '<a href="javascript:alert(1)" onclick="x()">bad</a><script>x()</script>',
      );
      return (
        body.querySelector('a').hasAttribute('href') ||
        body.querySelector('a').hasAttribute('onclick') ||
        Boolean(body.querySelector('script'))
      );
    }),
    false,
  );
  if (process.env.TEST_PACKAGES === '1') {
    await page.evaluate(() => {
      NotebookOnline.setSettings({mode: 'reactive'});
    });
    await source(code('x=21') + '\n' + code('x*2'));
    await run();
    await expect(page.locator('.cell-output').last()).toHaveText('42');
    // Editing an ancestor reruns its descendants.
    await page.evaluate(() => {
      NotebookOnline.setSettings({autorun: true});
      NotebookOnline.editCell(0, 'x=3');
    });
    await expect(page.locator('.cell-output').last()).toHaveText('6', {timeout: 60000});
    // Moving a public definition preserves its new value throughout the rerun.
    await page.evaluate(() => {
      NotebookOnline.setSettings({autorun: false});
    });
    await source(code('y=2') + '\n' + code('x=21') + '\n' + code('x*y'));
    await run();
    await expect(page.locator('.cell-output').last()).toHaveText('42');
    await source(code('x=21') + '\n' + code('y=2') + '\n' + code('x*y'));
    await run();
    await expect(page.locator('.cell-output').last()).toHaveText('42');
    // Public names shadowing builtins still determine reactive execution order.
    await source(code('sum([1,2])') + '\n' + code('sum=lambda values:42'));
    await run();
    await expect(page.locator('.cell-output').first()).toHaveText('42');
    // Private globals are isolated without changing keyword parameters or methods.
    await source(
      code(
        'import math as _module\n_offset=40\ndef _helper(*, _value=2): return _offset+_value\nclass _Example:\n    def _method(self, _value=2): return _helper(_value=_value)\nanswer=_Example()._method(_value=2)',
      ) +
        '\n' +
        code('import json as _module\n_offset=100') +
        '\n' +
        code('answer'),
    );
    await run();
    await expect(page.locator('.cell-output').last()).toHaveText('42');
    await page.evaluate(() => NotebookOnline.run(0));
    await expect(page.locator('.cell-output').last()).toHaveText('42');
    // Python %%sql cells have the same graph bindings as native SQL cells.
    await source(
      code('int(totals.iloc[0]["total"])') +
        '\n' +
        code('%%sql totals\nselect sum(x) as total from df') +
        '\n' +
        code('import pandas as pd\ndf=pd.DataFrame({"x":[1,2,3]})'),
    );
    await run();
    await expect(page.locator('.cell-output').first()).toHaveText('6');
    // Native widget updates only rerun referencing cells.
    await page.evaluate(() => {
      NotebookOnline.setSettings({autorun: false});
    });
    await source(
      code('import marimo as mo\nslider=mo.ui.slider(0,10,value=2,label="Count")\nslider') +
        '\n' +
        code('slider.value*2'),
    );
    await run();
    await expect(page.locator('.cell-output').last()).toHaveText('4');
    await page.locator('input[type=range]').evaluate(input => {
      input.value = '7';
      input.dispatchEvent(new Event('change', {bubbles: true}));
    });
    await expect(page.locator('.cell-output').last()).toHaveText('14');
    // Real SQL sees a dataframe and binds its result for the following Python cell.
    await source(
      code('import pandas as pd\ndf=pd.DataFrame({"x":[1,2,3]})') +
        '\n```{sql}\n#| output: totals\nselect sum(x) as total from df\n```\n\n' +
        code('int(totals.iloc[0]["total"])'),
    );
    await run();
    await expect(page.locator('.cell-output').last()).toHaveText('6');
    // Linear mode tolerates redefinition and keeps execution counts.
    await page.evaluate(() => {
      NotebookOnline.stop();
      NotebookOnline.setSettings({mode: 'linear'});
    });
    await source(code('count=0') + '\n' + code('count+=1\ncount'));
    await run();
    assert.equal(await page.evaluate(() => NotebookOnline.cells()[1].executionCount), 2);
    await page.evaluate(() => NotebookOnline.run(1));
    await expect(page.locator('.cell-output').last()).toHaveText('2');
    // Stop kills an infinite loop and the next run gets a usable kernel.
    await source(code('while True: pass'));
    await page.evaluate(() => {
      void NotebookOnline.run();
    });
    await page.waitForFunction(() => NotebookOnline.cells()[0].status === 'running');
    await page.locator('#stop').click();
    assert.equal(await page.evaluate(() => NotebookOnline.isBusy()), false);
    await source(code('1+1'));
    await run();
    await expect(page.locator('.cell-output').last()).toHaveText('2');
    await source(code('40+2'));
    await page.evaluate(() => NotebookOnline.openEditor(0));
    await page.keyboard.press('Shift+Enter');
    await expect(page.locator('.cell-output').first()).toHaveText('42');
    await expect(page.locator('.cell')).toHaveCount(2);
    assert.equal(await page.evaluate(() => NotebookOnline.cells()[0].status), 'ok');
    // Notebook code observes an opaque worker without storage or nested-worker capabilities.
    await source(
      code(
        'import js\nprint(js.location.origin)\nprint(js.indexedDB, js.caches, js.Worker, js.importScripts)',
      ),
    );
    await run();
    const isolation = await page.locator('.cell-output').textContent();
    assert.ok(isolation.includes('null'), isolation);
    assert.ok(isolation.includes('None'), isolation);
  }
  // AI provider is a deterministic mock; accepting a proposal must not run it.
  await source('# Hello\n');
  await page.route('https://api.openai.com/v1/chat/completions', async route => {
    const response = mockAiResponse(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: response.headers.get('Content-Type'),
      body: await response.text(),
    });
  });
  await fromMore('#ask-open');
  await expect(page.getByLabel('Describe a change')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.fk-more').click();
  await page.getByRole('button', {name: 'AI settings', exact: true}).click();
  const settings = page.locator('#ai-settings');
  await settings.getByLabel('Provider', {exact: true}).selectOption('openai');
  await settings.getByLabel('API key', {exact: true}).fill('probe-notebook-key-do-not-store');
  await settings.getByRole('button', {name: 'Connect key', exact: true}).click();
  for (const period of ['total', 'day', 'month'])
    await settings.getByLabel(period + ' spending cap').fill('1');
  await settings.getByRole('button', {name: 'Set spending caps'}).click();
  await settings.getByRole('button', {name: 'Close', exact: true}).click();
  await page.locator('#fk-more-drawer .fk-close').click();
  await fromMore('#ask-open');
  await page.getByLabel('Change model').selectOption('openai:gpt-4.1-mini-2025-04-14');
  await page.getByLabel('Describe a change').fill('uppercase');
  await page.getByLabel('Allow sending this document', {exact: true}).check();
  await page.locator('#ai-send').click();
  await expect(page.locator('#ai-accept')).toBeVisible();
  assert.equal(await page.evaluate(() => NotebookOnline.snapshot().src), '# Hello\n');
  await page.locator('#ai-accept').click();
  await expect
    .poll(() => page.evaluate(() => NotebookOnline.snapshot().src), {timeout: 60000})
    .toBe('# HELLO\n');
  assert.equal(await page.evaluate(() => NotebookOnline.isBusy()), false);
  await page.getByRole('button', {name: 'Undo AI change'}).click();
  assert.equal(await page.evaluate(() => NotebookOnline.snapshot().src), '# Hello\n');
  await page.keyboard.press('Escape');
  const leaked = await page.evaluate(() =>
    [localStorage, sessionStorage].some(storage =>
      Array.from({length: storage.length}, (_, i) => storage.getItem(storage.key(i)))
        .join('')
        .includes('probe-notebook-key-do-not-store'),
    ),
  );
  assert.equal(leaked, false);
  // HashBin accepts only the canonical address: saving starts there, and is explained elsewhere.
  for (const [address, saves] of [
    ['https://notebook.hashbin.page/', true],
    ['https://curtcox.github.io/notebooks/', false],
  ]) {
    const context = await browser.newContext({serviceWorkers: 'block'});
    await context.route(/^https:\/\/hashbin\.org\//, route =>
      route.fulfill({contentType: 'text/html', body: 'Review'}),
    );
    await context.route(
      url => url.href.startsWith(address),
      async route => {
        const path = route.request().url().slice(address.length);
        await route.fulfill({
          response: await route.fetch({url: 'http://127.0.0.1:8000/' + path}),
        });
      },
    );
    const site = await context.newPage();
    await site.goto(address + '?run=0');
    await site.waitForSelector('body[data-ready="true"]');
    await site.locator('.fk-more').click();
    assert.equal(await site.locator('#hashbin-setup').count(), saves ? 0 : 1);
    await site.locator('#fk-more-drawer').getByRole('button', {name: 'Save to HashBin'}).click();
    const dialog = site.getByRole('dialog', {name: 'Save to HashBin'});
    const review = dialog.getByRole('button', {name: 'Review on HashBin'});
    if (saves) {
      await expect(review).toBeEnabled();
      const [popup] = await Promise.all([context.waitForEvent('page'), review.click()]);
      await popup.waitForURL(/^https:\/\/hashbin\.org\/publish/);
      assert.equal(new URL(popup.url()).searchParams.get('redirect_uri'), address);
    } else {
      await expect(dialog).toContainText('works only at https://notebook.hashbin.page/');
      await expect(review).toBeDisabled();
      assert.equal(await dialog.getByRole('button', {name: /report/i}).count(), 0);
    }
    await context.close();
  }
  // Large notebooks keep Ace instances near the visible viewport.
  await source(Array.from({length: 200}, (_, i) => code('x' + i + '=' + i)).join('\n'));
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.cell').count(), 200);
  assert.ok((await page.evaluate(() => NotebookOnline.editorCount())) < 50);
  await source('# On a small screen\n\n' + code('x=2'));
  await page.setViewportSize({width: 360, height: 780});
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.locator('[role=tab]').count(), 3);
  await page.screenshot({path: 'test-results/mobile.png', fullPage: true});
  if (process.env.FULL_GALLERY === '1') {
    for (const example of examples) {
      await page.goto('http://127.0.0.1:8000/?run=0&example=' + example.id);
      await page.waitForSelector('body[data-ready="true"]');
      await expect(page.locator('#title')).toHaveText(example.title);
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    'Browser notebook execution, imports, exports, AI, isolation and mobile acceptance passed.',
  );
} finally {
  await browser.close();
}

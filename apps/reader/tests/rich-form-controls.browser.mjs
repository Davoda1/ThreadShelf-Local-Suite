import {testModuleSpecifier} from './esm-module-specifier.mjs';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const scratch = await mkdtemp(path.join(tmpdir(), 'reader-archived-forms-'));
const {chromium} = await import(testModuleSpecifier(process.env.THREADSHELF_PLAYWRIGHT_MODULE || 'playwright'));
let browser;
try {
  const fixtures = await Promise.all(['checklist', 'scorecard'].map(
    name => readFile(path.join(root, 'tests/fixtures/saved-'+name+'.txt'), 'utf8')
  ));
  const bundle = path.join(scratch, 'forms.js');
  await build({
    stdin: {
      contents: `
        import {ConversationRenderer} from './src/reader/renderer.js';
        import {mountLocalWidgetInteractions} from './src/reader/rich-renderer.js';
        window.verifyForms = (source) => {
          const main = document.querySelector('main');
          const render = value => ConversationRenderer.prototype.processMessageContent(value, {}, 'assistant');
          main.innerHTML = render(source);
          return mountLocalWidgetInteractions(main, {renderMarkdown: render, copyText: async value => { window.copied = value; }});
        };`,
      resolveDir: root
    },
    bundle: true, format: 'iife', outfile: bundle, logLevel: 'silent'
  });
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.READER_CHROMIUM || undefined,
    args: ['--disable-dev-shm-usage']
  });
  const page = await browser.newPage({viewport: {width: 680, height: 580}});
  await page.setContent('<main class="message-content"></main>');
  await page.addScriptTag({path: bundle});
  await page.evaluate(input => { window.verifyForms(input); }, fixtures.join('\n\n'));

  const checklist = page.locator('.rich-checklist');
  const boxes = checklist.getByRole('checkbox');
  assert.equal(await boxes.count(), 3);
  assert.equal(await boxes.nth(1).isChecked(), true);
  await boxes.nth(0).check();
  assert.equal(await checklist.locator('.rich-checklist-count').textContent(), '2 of 3 completed');
  await checklist.getByRole('button', {name: 'Copy list'}).click();
  assert.equal(await page.evaluate(() => window.copied),
    '[x] Prepare cards: Choose three sample cards.\n[x] Review cards: Check each label.\n[ ] File cards: Keep related cards together.');

  const scorecard = page.locator('.rich-scorecard');
  const firstRow = scorecard.locator('tbody tr').first();
  await firstRow.getByRole('button', {name: 'Increase score · North · Layout'}).click();
  assert.equal(await firstRow.getByRole('button', {name: 'Increase score · North · Layout'}).isDisabled(), true);
  assert.equal(await firstRow.getByRole('button', {name: 'Decrease score · South · Layout'}).isDisabled(), true);
  assert.deepEqual(await scorecard.locator('.rich-form-total').allTextContents(), ['2 / 100', '2 / 100']);
  await scorecard.getByRole('button', {name: 'Copy scores'}).click();
  assert.equal(await page.evaluate(() => window.copied),
    'Card comparison report\n\nLayout (max 2): North 2, South 0\nContents (max 98): North 0, South 2\n\nTOTAL: North 2/100 | South 2/100');
  await scorecard.getByRole('button', {name: 'Reset'}).click();
  assert.deepEqual(await scorecard.locator('.rich-form-score').allTextContents(), ['0', '0', '0', '0']);
  assert.deepEqual(await scorecard.locator('progress').evaluateAll(nodes => nodes.map(n => n.value)), [0, 0]);
  assert.equal(await checklist.locator('.rich-form-count').textContent(), '2');
  console.log('Archived form rendering, state isolation, accessible controls and exact clipboard text passed.');
} finally {
  if (browser) await browser.close();
  await rm(scratch, {recursive: true, force: true});
}

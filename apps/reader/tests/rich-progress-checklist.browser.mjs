import {testModuleSpecifier} from './esm-module-specifier.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const fixture = (await readFile(new URL('./fixtures/saved-progress-checklist.txt', import.meta.url), 'utf8')).trimEnd();
// The source exposed to Copy can contain line endings from several export editors.
const endings = ['\r\n', '\n', '\r'];
let line = 0;
const source = fixture.replace(/\r\n?|\n/g, () => endings[line++ % endings.length]);
const css = await readFile(new URL('../src/reader/rich-form-controls.css', import.meta.url), 'utf8');
const bundle = await build({absWorkingDir:root, stdin:{
  contents:"export {ConversationRenderer} from './src/reader/renderer.js';", resolveDir:root
}, bundle:true, format:'iife', globalName:'ReaderTest', outfile:'form-test.js', write:false, logLevel:'silent'});
const {chromium} = await import(testModuleSpecifier(process.env.THREADSHELF_PLAYWRIGHT_MODULE || 'playwright'));
const browser = await chromium.launch({executablePath:process.env.READER_CHROMIUM || undefined});
try {
  const page = await browser.newPage({viewport:{width:1190,height:880}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setContent('<main></main>');
  await page.addStyleTag({content:css});
  await page.addScriptTag({content:bundle.outputFiles.find(file=>file.path.endsWith('.js')).text});
  await page.evaluate(source => {
    const root = document.querySelector('main');
    window.copyEvents = [];
    window.desktop = {capabilities:{clipboardWrite:true}, invoke:async (action, data) => {
      if (action === 'html.preview.closeAll') return;
      if (action !== 'clipboard.write') throw Error('Unexpected bridge operation');
      window.copyEvents.push(data.text);
    }};
    window.openExample = () => {
      window.exampleRenderer?.destroy();
      root.replaceChildren();
      window.exampleRenderer = new ReaderTest.ConversationRenderer(root);
      for (const id of ['one','two']) root.append(window.exampleRenderer.createMessageElement({
        message_id:id, role:'assistant', content:source
      }));
    };
    window.openExample();
  }, source);
  const article = page.locator('article').first();
  const card = article.locator('.rich-progress-checklist');
  const boxes = card.getByRole('checkbox');
  const checkCount = async value => {
    assert.equal(await card.locator('output').textContent(), value+' / 7');
    assert.deepEqual(await card.getByRole('progressbar').evaluate(el=>[el.value,el.max]), [value,7]);
    assert.equal(await card.locator('input:checked').count(), value);
  };
  assert.equal(await boxes.count(), 7);
  assert.equal(await card.locator('.rich-form-detail').count(), 7);
  await checkCount(0);
  await article.locator('[data-copy-message]').click();
  await page.keyboard.press('Tab');
  assert.equal(await boxes.first().evaluate(el=>el === document.activeElement && el.matches(':focus-visible')), true);
  assert.equal(await boxes.first().getAttribute('aria-description'), 'Compare the printed proof with the approved artwork.');
  await page.keyboard.press('Space');
  await checkCount(1);
  await boxes.nth(1).check();
  await boxes.nth(2).check();
  await checkCount(3);
  await page.setViewportSize({width:680,height:540});
  await page.emulateMedia({colorScheme:'dark',forcedColors:'active'});
  await checkCount(3);
  assert.equal(await card.evaluate(node=>node.scrollWidth<=node.clientWidth), true);
  for (let i=3;i<7;i++) await boxes.nth(i).check();
  await checkCount(7);
  await boxes.last().uncheck();
  await boxes.last().dispatchEvent('change');
  await checkCount(6);
  assert.equal(await page.locator('article').nth(1).locator('output').textContent(), '0 / 7');
  await article.locator('[data-copy-message]').click();
  assert.deepEqual(await page.evaluate(()=>window.copyEvents), [source,source]);
  assert.equal(await article.evaluate(el=>el.sourceText), source);
  await page.evaluate(()=>window.openExample());
  await checkCount(0);
  assert.equal(await page.locator('article .rich-progress-checklist').count(), 2);
  await boxes.last().check();
  await checkCount(1);
  await page.evaluate(()=>window.exampleRenderer.destroy());
  await boxes.first().check();
  assert.equal(await card.locator('output').textContent(),'1 / 7', 'Destroyed renderer removes its delegated listener');
  assert.deepEqual(errors, []);
  console.log('Progress checklist passed under Chromium '+browser.version()+
    ' (0, 1, 3, 7, deselect, keyboard, resize, forced colours, isolation, rebuild, original Copy dispatch).');
} finally {
  await browser.close();
}

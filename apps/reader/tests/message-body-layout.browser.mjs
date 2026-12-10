import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {testModuleSpecifier} from './esm-module-specifier.mjs';
import {testMessageBodyLayout} from './helpers/message-body-layout.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const {chromium} = await import(testModuleSpecifier(process.env.THREADSHELF_PLAYWRIGHT_MODULE || 'playwright'));
const {outputFiles} = await build({
  absWorkingDir:root, stdin:{resolveDir:root, contents:`
    import './src/ui/style.css';
    import './src/ui/themes.css';
    import './src/ui/code-themes.css';
    import {ReaderView} from './src/reader/reader.js';
    window.reader = new ReaderView({container:document.getElementById('readerHost'), settings:{language:'en',compact:true,animations:false}});
  `}, bundle:true, format:'iife', outfile:'layout.js', write:false, loader:{'.woff2':'dataurl'},
});
const browser = await chromium.launch({executablePath:process.env.READER_CHROMIUM || undefined});
try {
  const page = await browser.newPage({viewport:{width:1080,height:760}});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const scripts = new Set(['mathjax-assistive-mml.js','mathjax-compat.js','mathjax-original-tex-font.js','mathjax-tex-svg.js','mermaid.min.js']);
  await page.route('**/*', route => {
    const url = new URL(route.request().url()), name = url.pathname.slice(1);
    if (url.origin !== 'http://layout.test') return route.abort();
    if (scripts.has(name)) return route.fulfill({path:fileURLToPath(new URL('../public/'+name, import.meta.url)),contentType:'text/javascript'});
    if (name) return route.abort();
    return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en" data-theme="dark" data-ui-palette="default" data-code-theme="default"><body><div id="readerHost"></div></body></html>'});
  });
  await page.goto('http://layout.test/');
  await page.addStyleTag({content:outputFiles.find(f=>f.path.endsWith('.css')).text});
  await page.addStyleTag({content:'html, body { height:100%; margin:0; overflow:hidden } #readerHost { height:calc(100vh - 140px); width:calc(100vw - 245px); margin:70px 0 0 245px; position:relative }'});
  await page.addScriptTag({content:outputFiles.find(f=>f.path.endsWith('.js')).text});
  const observations = await testMessageBodyLayout(page);
  assert.equal(observations.length,18);
  assert.deepEqual(errors,[]);
  console.log('18 message-body layout and prompt-threshold checks passed.');
} finally {
  await browser.close();
}

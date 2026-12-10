'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');

// Verify the generated bundle and its actual global bindings.
const browser = vm.createContext({crypto: webcrypto, atob, URL});
browser.window = browser;
for (const filename of ['vendor/marked.umd.js', 'vendor/reader-rich.js', 'renderer/demo-data.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', filename), 'utf8'), browser, {filename});
}
const {Parser, Assets} = browser.TSARich;

test('the Alternative bundle isolates a rejected card and renders the next finite SVG', () => {
  const damaged = '<card broken="true">Unrecognised filter</card>';
  const svg = '<svg viewBox="0 0 32 8">{#each Array.from({length:4}) as _,n}' +
    '<rect x={n*8} y="0" width="8" height="8" fill={["#111","#ddd"][n%2]}/>{/each}</svg>';
  const parsed = Parser.prepareRichMarkdown(damaged + '\n\n' + svg, {preserveRejected: true});
  const [rejected, diagram] = parsed.records.values();
  assert.equal(parsed.records.size, 2);
  assert.equal(rejected.kind, 'inert-source');
  assert.equal(rejected.source, damaged);
  assert.equal(diagram.children.length, 4);
  assert.deepEqual(Array.from(diagram.children, rect => [Number(rect.attrs.x), rect.attrs.fill]),
    [[0,'#111'], [8,'#ddd'], [16,'#111'], [24,'#ddd']]);
});

test('only an unambiguous explicit query is eligible for a retained raster', () => {
  const url = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
  const bare = {url, label: 'Focus plate'};
  assert.equal(Assets.normalizeSavedRasterAssets([bare]).images[0].query, undefined);
  assert.equal(Assets.normalizeSavedRasterAssets([{...bare, query:'lens'}]).images[0].query, 'lens');
  assert.equal(Assets.normalizeSavedRasterAssets([{...bare, query:'lens'}, {...bare, query:'cap'}]).images[0].query, undefined);
});

test('the server renderer passes a short ordinary chapter index to Markdown without consuming rich time', () => {
  const links = Array.from({length: 9}, (_, i) =>
    '| Archived chapter ' + (i + 1) + ' | [Read chapter](https://example.org/chapter-' + i + ') |');
  const source = ['## Observing guide', '', '| Chapter | Link |', '| --- | --- |', ...links].join('\n');
  const clock = vm.runInContext('Date', browser), previous = clock.now;
  let time = 0, prepared;
  try {
    clock.now = () => (time += Parser.RICH_LIMITS.milliseconds + 1);
    prepared = Parser.prepareRichMarkdown(source, {preserveRejected: true});
  } finally { clock.now = previous; }
  assert.equal(!!prepared.literalOnly, false);
  assert.equal(prepared.content, source);
  assert.equal(prepared.records.size, 0);
  const html = browser.marked.parse(prepared.content);
  assert.match(html, /<h2>Observing guide<\/h2>/);
  assert.match(html, /<table>/);
  assert.equal((html.match(/<a href=/g) || []).length, 9);
  assert.equal((html.match(/<tr>/g) || []).length, 10);
});

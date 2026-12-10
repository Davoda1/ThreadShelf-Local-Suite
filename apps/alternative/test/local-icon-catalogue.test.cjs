'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { importLocalIconCatalogue, readLocalIconCatalogue } = require('../core/local-icon-catalogue.cjs');

const app = path.resolve(__dirname, '..');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');

test('all public shape slots match the offline import map and attributed source inventory', async () => {
  const provenance = JSON.parse(await fs.readFile(path.join(app, 'vendor/licenses/Viewer-Icon-Provenance.json')));
  const map = JSON.parse(await fs.readFile(path.join(app, 'core/viewer-icon-extraction-map.json')));
  const graph = await fs.readFile(path.join(app, 'vendor/official-icon-data.js'));
  assert.equal(hash(graph), map.publicGraphSha256);
  assert.equal(hash(graph), provenance.publicGraphSHA256);
  assert.equal(Object.keys(provenance.shapes).length, 2280);
  assert.deepEqual(graph, await fs.readFile(path.join(app, 'vendor/reader-source/shared/official-icon-data.js')));
  const shapes = graph.toString().split('export const iconShapes = [\n')[1].split('];\n')[0].trimEnd().split('\n').map(line => JSON.parse(line.slice(0, -1)));
  assert.equal(shapes.filter(Boolean).length, 2280);
  assert.equal(map.entries.length, 177);
  assert.deepEqual(map.entries.map(([slot]) => slot), shapes.flatMap((shape, slot) => shape === null ? [slot] : []));
});

test('the native importer reads verified local bytes, shares persisted shapes and preserves them after rejection', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'threadshelf-icons-test-'));
  t.after(() => fs.rm(directory, { recursive:true, force:true }));
  const graph = path.join(directory, 'synthetic-graph.js'), map = path.join(directory, 'synthetic-map.json');
  const viewer = path.join(directory, 'synthetic-viewer.html');
  const source = 'throw new Error("Viewer code must never execute"); /*blue*/';
  const graphBytes = 'synthetic public graph';
  const digest = hash(source);
  const entries = Array.from({length:177}, (_, i) => [i, 1, false, ['svg', [['fill', [0, source.indexOf('blue'), 4]]]]]);
  const rows = entries.map(([index]) => [index, [1, false, ['svg', {fill:'blue'}]]]);
  const options = { directory, graph, map, python:process.platform === 'win32' ? 'python.exe' : 'python3',
    helper:path.join(app, 'core/extract-viewer-icons.py') };
  await fs.writeFile(graph, graphBytes);
  await fs.writeFile(map, JSON.stringify({schema:1, moduleBytes:Buffer.byteLength(source), moduleSha256:digest,
    publicGraphSha256:hash(graphBytes), rowsSha256:hash(JSON.stringify(rows)), svgPayloads:[], entries}));
  await fs.writeFile(viewer, `<script type="module" crossorigin>${source}</script>`);
  assert.deepEqual(await readLocalIconCatalogue(options), []);
  assert.deepEqual(await importLocalIconCatalogue(viewer, options), rows);
  assert.deepEqual(await readLocalIconCatalogue(options), rows);
  await fs.writeFile(viewer, '<html>Unknown viewer</html>');
  await assert.rejects(importLocalIconCatalogue(viewer, options));
  assert.deepEqual(await readLocalIconCatalogue(options), rows);
  await fs.writeFile(path.join(directory, 'viewer-icons-v1.json'), '[]');
  assert.deepEqual(await readLocalIconCatalogue(options), []);
});

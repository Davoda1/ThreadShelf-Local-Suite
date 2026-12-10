import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createOfficialIcon, resolveOfficialIcon, widgetIconName, installLocalIconCatalogue} from '../src/reader/official-icons.js';
import {iconShapes, nativeRoutes, lucideRoutes, vendorRoutes, nativeAliases, lightRoutes} from '../src/reader/official-icon-data.js';
import {parseRichSpan} from '../src/reader/rich-parser.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/export-icon-routes.json', import.meta.url)));
const hash = value => createHash('sha256').update(value).digest('hex');
const document = {
  createElement(tag) { return this.createElementNS(null, tag); },
  createTextNode(textContent) { return {textContent}; },
  createElementNS(namespace, tag) {
    return {tag, namespace, attrs:{}, children:[], classList:{add(){}},
      append(child) { this.children.push(child); },
      setAttribute(key, value) { this.attrs[key] = value; },
      setAttributeNS(_ns, key, value) { this.attrs[key] = value; }};
  },
};

test('the complete export name oracle resolves with its namespace precedence', () => {
  assert.equal(fixtures.length, 2985);
  for (const [given, expected] of fixtures) assert.equal(resolveOfficialIcon(given), expected, given);
  for (const name of ['__proto__','constructor','hasOwnProperty','index','lucide:index']) {
    assert.equal(createOfficialIcon(document, name), null);
  }
  assert.deepEqual([nativeRoutes, lucideRoutes, vendorRoutes, nativeAliases, lightRoutes].map(x => Object.keys(x).length),
    [874, 1737, 32, 305, 8]);
  assert.equal(iconShapes.length, 2457);
  for (const name of ['keys','profile','profile-card','write','wreath']) assert.ok(resolveOfficialIcon(widgetIconName(name)));
});

test('official SVG assets preserve path geometry, weight and source paint', () => {
  for (const [name, weight, size, pathDigest, route] of [
    ['check', undefined, 24, '7ac69c8a416654db81d7', 'check'],
    ['check-circle-filled', undefined, 24, 'efe77aada03c02468295', 'check-circle-filled'],
    ['refresh-cw', undefined, 24, '6e6dfca4b47a5a94bc99', 'regenerate'],
    ['folder', undefined, 20, '80a32d5a2549a0a4895a', 'folder'],
    ['file', undefined, 24, 'c24498e44e9d8eb3d837', 'file'],
    ['Search', 'light', 16, '6d38ffc9beaa7fc5b77c', 'search'],
  ]) {
    const svg = createOfficialIcon(document, name, weight);
    if (!svg) { assert.equal(iconShapes[(weight === 'light' ? lightRoutes : nativeRoutes)[route]], null); continue; }
    assert.equal(svg.attrs.viewBox, '0 0 '+size+' '+size);
    assert.equal(svg.attrs['data-icon-route'], route);
    assert.equal(hash(svg.children[0].attrs.d).slice(0,20), pathDigest);
  }
  for (const [name, route] of [['swords','lucide:swords'],['Sword','lucide:sword'],['lucide:check-circle','lucide:check-circle']]) {
    const svg = createOfficialIcon(document, name);
    assert.equal(svg.attrs['data-icon-route'], route);
    assert.equal(svg.attrs.stroke, 'currentColor');
    assert.equal(svg.attrs.fill, 'none');
  }
  for (const name of Object.keys(lightRoutes)) {
    assert.equal(parseRichSpan('<icon name="'+name+'" weight="light"/>').attrs.weight,'light');
    if (iconShapes[lightRoutes[name]] && iconShapes[nativeRoutes[name]]) assert.notDeepEqual(createOfficialIcon(document, name, 'light').children, createOfficialIcon(document, name).children);
  }
});

test('local catalogue fills only reserved shapes and clears cleanly', () => {
  assert.equal(iconShapes.filter(Boolean).length, 2280);
  const route = 'vendor:kakao:komi', index = vendorRoutes[route];
  assert.equal(iconShapes[index], null);
  const sample = iconShapes[lucideRoutes.swords];
  const alwaysPublic = 'lucide:swords';
  assert.equal(createOfficialIcon(document, route), null);
  try {
    installLocalIconCatalogue([[index, sample], [lucideRoutes.swords, []]]);
    assert.equal(createOfficialIcon(document, route).attrs['data-icon-route'], route);
    assert.equal(createOfficialIcon(document, alwaysPublic).attrs['data-icon-route'], alwaysPublic);
    assert.equal(createOfficialIcon(document, route, undefined, {remaining:0}).textContent, route);
  } finally {
    installLocalIconCatalogue([]);
  }
  assert.equal(createOfficialIcon(document, route), null);
});

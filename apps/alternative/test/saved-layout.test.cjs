'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');

const root = path.join(__dirname, '..');
const page = vm.createContext({crypto: webcrypto, atob, URL});
page.window = page;
for (const name of ['vendor/marked.umd.js', 'vendor/reader-rich.js', 'renderer/message-visibility.js', 'renderer/content.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), page, {filename: name});
}
const {Parser, Context, Assets} = page.TSARich;
const archiveData = data => vm.runInContext('(' + JSON.stringify(data) + ')', page);

test('independent gallery layouts keep track counts, alignments, captions and old prices', () => {
  for (const [count, gap, align] of [[2, 1, 'baseline'], [4, 3, 'end']]) {
    const source = '<grid columns=' + count + ' gap=' + gap + '><grid-item><row align=' + align +
      '><AsyncImage ref="cover" fit="contain"/><text lineThrough={true}>12 EUR</text>' +
      '<caption>Archive cover</caption></row></grid-item></grid>';
    const node = Parser.parseRichSpan(source);
    assert.equal(node.attrs.columns, count);
    assert.equal(node.attrs.gap, gap);
    const row = node.children[0].children[0];
    assert.equal(row.attrs.align, align);
    assert.equal(row.children[0].attrs.ref, 'cover');
    assert.equal(row.children[1].attrs.lineThrough, true);
    assert.equal(row.children[2].children[0].text, 'Archive cover');
  }
});

test('product and link bindings respect the raw source message identity', () => {
  for (const [id, sourceId, price] of [['turn3product0', 'turn7view1', '8 EUR'], ['turn4product2', 'turn9view4', '16 GBP']]) {
    const item = {cite: id, title: 'Pocket notebook', price};
    const pageUrl = 'https://example.test/' + sourceId;
    const source = archiveData({raw: {mapping: {
      node: {message: {id: 'bound', metadata: {content_references: [
        {type:'products', products:[item]}, {type:'webpage', ref_id:sourceId, url:pageUrl, title:'Listing'},
      ]}}},
    }}});
    const resolve = Context.createRichContextResolver(source);
    const bound = resolve(archiveData({source_node_id:'node', source_message_id:'bound'}));
    assert.equal(bound.products[id].displayed_price, price);
    assert.equal(bound.references[sourceId].url, pageUrl);
    const other = resolve(archiveData({source_node_id:'node', source_message_id:'another'}));
    assert.equal(other.products, undefined);
    assert.equal(other.references[sourceId], undefined);
    const row = Parser.parseRichSpan('<row><title>{' + id + '.displayed_price}</title><Link url={' +
      sourceId + '.url.uri}>Listing</Link></row>');
    assert.equal(row.children[0].children[0].kind, 'product-field');
    assert.equal(row.children[1].linkRef, sourceId);
  }
});

test('raster reference aliases and collisions are resolved by attachment identity', () => {
  const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOGpG/EAAAAASUVORK5CYII=';
  for (const field of ['ref','ref_id']) {
    const getImages = records => Assets.normalizeSavedRasterAssets(archiveData(records)).images;
    const single = getImages([{url:gif, [field]:'cover'}, {url:gif, [field]:'alias'}]);
    assert.deepEqual(Array.from(single[0].refs), ['cover','alias']);
    const conflict = getImages([{url:gif, [field]:'cover'}, {url:png, [field]:'cover'}]);
    assert.equal(conflict.length, 2);
    assert.ok(conflict.every(image => !image.refs));
  }
});

test('the Settings release label matches the application metadata embedded in each package', () => {
  const product = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const html = fs.readFileSync(path.join(root, 'renderer/index.html'), 'utf8');
  const settings = html.match(/class="about-line"[^>]*>([\s\S]*?)<\/p>/);
  assert.ok(settings);
  assert.ok(settings[1].includes(product.productName + ' <strong>' + product.version + '</strong>'));
});

test('typed thoughts and recaps use exact message identities while plain JSON examples retain their source', () => {
  const body = {content_type:'thoughts', source_analysis_msg_id:'a', thoughts:[
    {summary:'Planning', content:'First paragraph.', chunks:[]},
    {content:'Second paragraph.', chunks:['Second ', 'paragraph.']},
  ]};
  const example = JSON.stringify(body, null, 2);
  for (const envelope of [body, {content_type:'reasoning_recap', content:'A saved recap.'}]) {
    const encoded = JSON.stringify(envelope, null, 2);
    const content = envelope.content || 'First paragraph.\n\nSecond paragraph.';
    const original = {id:'reply', author:{role:'assistant'}, content:envelope};
    const thread = archiveData({turns:[{source_role:'assistant', source_node_id:'node', source_message_id:'reply', ai:encoded}],
      raw:{mapping:{node:{message:original}}}});
    const [rendered] = page.TSAContent.normalize(thread);
    assert.equal(rendered.role, 'reasoning');
    assert.equal(rendered.displayContent, content);
    assert.equal(rendered.content, encoded);
    assert.equal(page.TSAContent.plainText(thread), 'Assistant\n\n' + encoded);
  }
  const [unbound] = page.TSAContent.normalize(archiveData({turns:[{ai:example}]}));
  assert.equal(unbound.role, 'assistant');
  assert.equal(unbound.content, example);
  assert.equal(unbound.displayContent, undefined);
  const [literal] = page.TSAContent.normalize(archiveData({messages:[{role:'assistant', content:'A JSON example:\n' + example}]}));
  assert.equal(literal.role, 'assistant');
  assert.equal(literal.displayContent, undefined);
});

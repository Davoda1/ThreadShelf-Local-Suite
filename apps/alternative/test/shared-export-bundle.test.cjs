'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');

const browser = vm.createContext({crypto:webcrypto, URL});
browser.window = browser;
for (const file of ['vendor/marked.umd.js', 'vendor/reader-rich.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), browser, {filename:file});
}
const rich = browser.TSARich;
const inPage = value => vm.runInContext('JSON.parse(' + JSON.stringify(JSON.stringify(value)) + ')', browser);

test('complete Markdown fences preserve the code body and its exact trailing blank lines', () => {
  for (const fence of ['```','~~~~']) {
    for (const body of ['', 'a', 'a\n', 'a\n\n', '\n', '\n\n']) {
      const token = browser.marked.lexer(fence + 'text\n' + body + '\n' + fence)[0];
      assert.equal(rich.ExportBlocks.markdownCodeText(token), body);
      assert.equal(rich.ExportBlocks.markdownCodeText({text:body}), body);
    }
  }
  const unclosed = browser.marked.lexer('```text\na\n\n')[0];
  assert.equal(rich.ExportBlocks.markdownCodeText(unclosed), unclosed.text);
});

test('fenced diagram examples retain their original line endings in the shipped renderer', () => {
  const diagram = ['<svg viewBox="0 0 16 8">', '{#each Array.from({length:2}) as _,n}',
    '<rect x={n*8} y="0" width="8" height="8" fill="#111"/>', '{/each}</svg>'];
  for (const ending of ['\n', '\r\n', '\r']) {
    const body = diagram.join(ending);
    const example = ['```text', body, '```'].join(ending);
    const prepared = rich.Parser.prepareRichMarkdown(example);
    assert.equal(prepared.records.size, 0);
    assert.equal(prepared.content, example);
    assert.equal(rich.Parser.prepareRichMarkdown(body).records.size, 1);
  }
});

test('the shipped bundle links the official catalog, weight and its namespace precedence', () => {
  for (const [name, route] of [
    ['folder','folder'], ['refresh-cw','regenerate'], ['swords','lucide:swords'],
    ['Github','lucide:github'], ['vendor:kakao:komi','vendor:kakao:komi'], ['lucide:index',null],
  ]) assert.equal(rich.Icons.resolveOfficialIcon(name), route);
  assert.equal(rich.Icons.widgetIconName('wreath'), 'featured-wreath');
  assert.equal(rich.IconData.iconShapes.length, 2457);
  assert.equal(rich.IconData.iconShapes.filter(Boolean).length, 2280);
  assert.equal(rich.IconData.iconShapes.filter(shape => shape === null).length, 177);
  assert.equal(typeof rich.Icons.installLocalIconCatalogue, 'function');
  const record = rich.Parser.parseRichSpan('<icon name="Search" weight="light"/>');
  assert.equal(record.attrs.weight, 'light');
  assert.notEqual(rich.IconData.lightRoutes.search, rich.IconData.nativeRoutes.search);
});

test('saved image and source records bind through the exact message and node IDs', () => {
  const message = {id:'photo', metadata:{content_references:[
    {type:'image_group', images:[{image_result:{title:'Bay', content_url:'https://images.example/bay.jpg',
      url:'https://source.example/bay'}}]},
    {type:'sources_footnote', sources:[{url:'https://source.example/bay', title:'Catalog'}]},
  ], view_state:{widgets:{'photo:0':{layout:'carousel', item_width:'175px', aspect_ratio:'5:4'}}}}};
  const thread = inPage({raw:{mapping:{n1:{message},n2:{message:{id:'other'}}}}});
  const lookup = rich.Context.createSavedMessageLookup(thread);
  const resolve = rich.Context.createRichContextResolver(thread);
  const turn = inPage({source_message_id:'photo',source_node_id:'n1'});
  assert.equal(lookup(turn), thread.raw.mapping.n1.message);
  const result = resolve(turn);
  assert.equal(result.imageGroups[0].images[0].contentUrl, 'https://images.example/bay.jpg');
  assert.equal(result.imageGroups[0].itemWidth, 175);
  assert.equal(result.sourceList[0].url, 'https://source.example/bay');
  const mismatch = inPage({source_message_id:'photo',source_node_id:'n2'});
  assert.equal(lookup(mismatch), null);
  assert.equal(resolve(mismatch).imageGroups, undefined);
  assert.equal(typeof rich.Renderer.appendSavedMessageReferences, 'function');
});

test('the linked chart adapter keeps the signed stacked intervals in source order', () => {
  const payload = inPage({chartType:'bar',xKey:'category',
    series:[{dataKey:'a',label:'First',stack:'sum'}, {dataKey:'b',label:'Second',stack:'sum'}],
    data:[{category:'North',a:2,b:3},{category:'South',a:-4,b:-2}]});
  const result = rich.Charts.normalizeChart(payload,{family:'charts_widget_v2'});
  assert.equal(result.ok, true, result.reason);
  assert.deepEqual(JSON.parse(JSON.stringify(result.chart.barGroups[0].bins.map(row=>row.segments))),
    [[[0,2],[2,5]],[[0,-4],[-4,-6]]]);
});

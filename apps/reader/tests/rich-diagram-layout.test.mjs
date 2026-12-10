import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRichSpan, prepareRichMarkdown, parseLocalWidgetSource, evaluateLocalWidget } from '../src/reader/rich-parser.js';

function descendants(node) {
  return [node, ...(node.children || []).flatMap(descendants)];
}

test('weighted rows retain a short final segment and the saved decimal precision', () => {
  const source = `<box>
    {#each [{unit:1600},{unit:1200}] as item}
      <row key={item.unit}><text>{(4100/item.unit).toFixed(1)}</text></row>
      <row gap="2px" height="12px">
        {#each Array.from({length:Math.ceil(4100/item.unit)},(_,i)=>i) as i}
          <box key={i} flex={Math.min(item.unit,Math.max(0,4100-i*item.unit))} height="100%"/>
        {/each}
      </row>
    {/each}
  </box>`;
  const nodes = descendants(parseRichSpan(source));
  assert.deepEqual(nodes.filter(n => n.kind === 'literal').map(n => n.text), ['2.6', '3.4']);
  const tracks = nodes.filter(n => n.tag === 'row' && n.attrs.height);
  const weights = tracks.map(row => row.children.filter(n => n.tag === 'box').map(n => n.attrs.flex));
  assert.deepEqual(weights, [[1600, 1600, 900], [1200, 1200, 1200, 500]]);
});

test('a local constant supplies numeric percentage widths and stays within its element', () => {
  const source = '<box>{@body const points=[{score:9},{score:2}]}' +
    '{#each points as p}<row key={p.score}><box width={`${p.score/10*100}%`}/>' +
    '<text>{p.score.toFixed(1)}%</text></row>{/each}</box>';
  const nodes = descendants(parseRichSpan(source));
  assert.deepEqual(nodes.filter(n => n.tag === 'box' && n.attrs.width).map(n => n.attrs.width), ['90%', '20%']);
  assert.deepEqual(nodes.filter(n => n.kind === 'literal').map(n => n.text), ['9.0','2.0']);
  assert.throws(() => parseRichSpan('<box>' + source + '<text>{points}</text></box>'));
  assert.equal(parseRichSpan('<box flex="0 0 72px" width="72px"/>').attrs.flex, '0 0 72px');
});

test('numbered layout lists keep Markdown children and their saved connection style', () => {
  const source = '<box><list marker="number" gap={2} connector="solid">' +
    '<list-item>**First**\n\nExplanation</list-item><list-item>**Second**</list-item></list></box>';
  const list = parseRichSpan(source).children[0];
  assert.equal(list.attrs.connector, 'solid');
  assert.deepEqual(list.children.map(n => n.tag), ['list-item','list-item']);
  assert.equal(list.children[0].children[0].text, '**First**\n\nExplanation');
  assert.throws(() => parseRichSpan('<list marker="number"><text>Mixed</text></list>'));
  assert.equal(prepareRichMarkdown('```text\n' + source + '\n```').records.size, 0);
  assert.equal(prepareRichMarkdown('<label>A caption</label>').records.size, 0);
});

test('a labeled archived slider recalculates with the saved formatting', () => {
  const source = '{@body const [n,setN] = DIL.useState(1)}\n' +
    '<box gap="1"><row><label>Sample count</label><text>{n.toFixed(1)}</text></row>' +
    '<slider min={0} max={3} step={0.1} value={n} onChange={setN}/></box>';
  const model = parseLocalWidgetSource(source);
  const updated = evaluateLocalWidget(model, { n: 2.5 }).flatMap(descendants);
  assert.equal(updated.find(n => n.kind === 'literal').text, '2.5');
  assert.equal(updated.find(n => n.tag === 'label').children[0].text, 'Sample count');
  assert.equal(updated.find(n => n.tag === 'box').attrs.gap, 1);
});

test('number formatting accepts the bounded saved operations', () => {
  for (const expr of ['Math.ceil(1,2)', 'Math.min(3,"4")', '(1/0).toFixed(1)',
    '(4).toFixed(21)', '(4).toFixed(-1)', 'Math.abs(-2)', '`${2}px`']) {
    assert.throws(() => parseRichSpan('<text>{' + expr + '}</text>'), SyntaxError, expr);
  }
  assert.throws(() => parseRichSpan('<box width={`${101}%`}/>'));
  assert.throws(() => parseRichSpan('<box flex="0 0 2049px"/>'));
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRichSpan, prepareRichMarkdown } from '../src/reader/rich-parser.js';

function shapes(columns) {
  const size = 96 / columns;
  const palette = ['#fa0', '#0a7', '#89c', '#923'];
  const index = columns === 4 ? '(i%4)' : 'Math.floor((i%8)/2)';
  return '<svg viewBox="0 0 96 96" width="100%">' +
    '{#each Array.from({length:' + columns * columns + '}) as _, i}' +
    '<rect x={i%' + columns + '*' + size + '} y={Math.floor(i/' + columns + ')*' + size + '}' +
    ' width="' + size + '" height="' + size + '" fill={' + JSON.stringify(palette) + '[' + index + ']}/>' +
    '{/each}</svg>';
}

test('nested cards interpret finite pixel sequences, source coordinates and bounded palette indexes', () => {
  const source = '<card gap={2}><title>Tiles</title><spacer/>' + shapes(4) + shapes(8) + '</card>';
  const tree = parseRichSpan(source);
  assert.equal(tree.source, source);
  assert.equal(tree.children[0].children[0].text, 'Tiles');
  assert.equal(tree.children[1].tag, 'spacer');
  const [small, large] = tree.children.slice(2).map(svg => svg.children);
  assert.equal(small.length, 16); assert.equal(large.length, 64);
  for (const [columns, cells] of [[4, small], [8, large]]) {
    const width = 96 / columns;
    cells.forEach((rect, index) => {
      assert.equal(rect.kind, 'static-svg'); assert.equal(rect.tag, 'rect');
      const x = index % columns, y = Math.floor(index / columns);
      assert.equal(Number(rect.attrs.x), width * x); assert.equal(Number(rect.attrs.y), width * y);
      assert.equal(Number(rect.attrs.width), width); assert.equal(Number(rect.attrs.height), width);
      const palette = ['#fa0', '#0a7', '#89c', '#923'];
      assert.equal(rect.attrs.fill, palette[Math.floor(x * 4 / columns)]);
      if (columns === 8) assert.equal(rect.attrs.fill, small[Math.floor(y / 2) * 4 + Math.floor(x / 2)].attrs.fill);
    });
  }
});

test('SVG labels and lines validate in their own grammar; ordinary rich text is retained', () => {
  const card = parseRichSpan('<card><text>Key</text><svg viewBox="0 0 90 60">' +
    '{#each [0,1] as n}<text x="1" y={7+n*14} fontSize="7" fill="currentColor">{["Up","Down"][n]}</text>' +
    '<line x1="20" y1={4+n*14} x2="75" y2={4+n*14} stroke="#012"/>{/each}</svg>' +
    '</card>');
  assert.equal(card.children[0].kind, 'component');
  const children = card.children[1].children;
  assert.deepEqual(children.map(n => n.kind), Array(4).fill('static-svg'));
  assert.deepEqual(children.map(n => n.tag), ['text','line','text','line']);
  assert.deepEqual([children[0].text, children[2].text], ['Up','Down']);
  assert.deepEqual([children[1].attrs.y1, children[3].attrs.y2], ['4','18']);
});

test('dimensions are tag-specific; the supported image fit is explicit', () => {
  const {children} = parseRichSpan('<card><box height={9} radius="2px"><box width="25%"/></box><AsyncImage query="tile map" fit="contain"/></card>');
  assert.equal(children[0].attrs.height, '9px');
  assert.equal(children[0].attrs.radius, '2px');
  assert.equal(children[0].children[0].attrs.width, '25%');
  assert.equal(children[1].attrs.fit, 'contain');
  for (const bad of ['<row height={9}/>', '<box width={9}/>', '<box height={2049}/>', '<box radius="65px"/>', '<box radius="-1px"/>', '<AsyncImage fit="paint"/>', '<spacer><text>Lost</text></spacer>']) {
    assert.throws(() => parseRichSpan(bad), SyntaxError, bad);
  }
});

test('out-of-range expansions and unsupported SVG content remain rejected', () => {
  const shape = expression => '<svg viewBox="0 0 2 2"><rect width="1" height="1" x={' + expression + '}/></svg>';
  for (const expr of ['[0,1][2]', '[0,1][-1]', '[0,1][1/2]', '[0][1/0]', '[0]["0"]', '[0]["constructor"]', 'Math.random()']) {
    assert.throws(() => parseRichSpan(shape(expr)), SyntaxError, expr);
  }
  for (const content of ['<text x="0"><title>markup</title></text>', '<line x1="0" x2="4" y1="0" y2="1" onclick="anything"/>',
    '<text fontSize="4096">label</text>', '<rect width="1" height="2" fill="url(#external)"/>', '<image href="https://example.invalid/fixture"/>',
    '<foreignObject/>', '<script/>', '{#each Array.from({length:513}) as _}{/each}',
    '{#each Array.from({length:256}) as _}<rect width="1" height="1"/>{/each}']) {
    assert.throws(() => parseRichSpan('<svg viewBox="0 0 4 4">' + content + '</svg>'), SyntaxError);
  }
});

test('known recovery spans preserve later rich and table siblings; ambiguous tails remain literal at display', () => {
  const good = '<card><title>Next</title></card>', table = '| One | Two |\n| --- | --- |\n| 1 | 2 |';
  for (const bad of ['<card gap={1} gap={2}>duplicate</card>', '<svg viewBox="0 0 2 2"><unsupported/></svg>', '<card unexpected="yes">Example: `</card>` then end.</card>',
    '<card unexpected="yes">Text with an unmatched ` character</card>',
    '<card unexpected="yes">Example: ``single ` and </card>`` then end.</card>']) {
    const result = prepareRichMarkdown([bad, good, table].join('\n\n'), { preserveRejected: true });
    const records = [...result.records.values()];
    assert.deepEqual(records.map(node => node.kind), ['inert-source', 'component']);
    assert.equal(records[0].source, bad); assert.equal(records[1].source, good);
    assert.ok(result.content.endsWith(table));
  }
  const whole = '<card unknown="yes">\n\n' + good + '\n\n[tail](https://example.invalid/)';
  const fallback = prepareRichMarkdown(whole, { preserveRejected: true });
  assert.equal(fallback.records.size, 1);
  assert.deepEqual([...fallback.records.values()].map(({kind,source})=>[kind,source]), [['inert-source',whole]]);
  assert.equal([...prepareRichMarkdown(good, { preserveRejected: true }).records.values()][0].tag, 'card');
});

test('new rich syntax in fenced, indented, inline and math examples stays literal', () => {
  const source = '<card>' + shapes(4) + '</card>';
  for (const example of ['```xml\n' + source + '\n```', '    ' + source, '`' + source + '`', '\\(' + source + '\\)']) {
    const result = prepareRichMarkdown(example, {preserveRejected: true});
    assert.equal(result.records.size, 0); assert.equal(result.content, example);
  }
});

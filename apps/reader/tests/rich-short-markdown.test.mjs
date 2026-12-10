import assert from 'node:assert/strict';
import test from 'node:test';
import { marked } from 'marked';
import { prepareRichMarkdown, RICH_LIMITS } from '../src/reader/rich-parser.js';

const prepare = source => prepareRichMarkdown(source, { preserveRejected: true });
function coldClock(run) {
  const ordinaryClock = Date.now;
  let time = 0;
  try {
    Date.now = () => (time += RICH_LIMITS.milliseconds + 1);
    return run();
  } finally { Date.now = ordinaryClock; }
}

test('small ordinary linked Markdown tables enter the renderer once on a cold first render', () => {
  const rows = Array.from({length: 9}, (_, i) =>
    `| Find topic ${i+1} and read its description | [Open chapter ${i+1}](https://example.org/guide-${i+1}) |`);
  const source = ['## Local reading guide', '', '**Topics**', '', '| Task | Destination |', '| --- | --- |', ...rows].join('\n');
  const prepared = coldClock(() => prepare(source));
  assert.equal(prepared.content, source);
  assert.equal(prepared.records.size, 0);
  assert.equal(!!prepared.literalOnly, false);
  const html = marked.parse(prepared.content);
  assert.match(html, /<h2>Local reading guide<\/h2>/);
  assert.match(html, /<table>/);
  assert.match(html, /<strong>Topics<\/strong>/);
  assert.equal((html.match(/<a href=/g) || []).length, 9);
  assert.equal((html.match(/<tr>/g) || []).length, 10);
});

test('direct rendering is bounded by size and complexity before leaving the rich scanner', () => {
  const examples = [
    ['compact text', 'a'.repeat(2048), false],
    ['longer text', 'a'.repeat(2049), true],
    ['line and table markers', '|'.repeat(65) + ' row', true],
    ['dense inline markup', '*'.repeat(129) + ' text', true],
    ['raw tag density', '<'.repeat(RICH_LIMITS.nodes + 1), true],
    ['delimiter density', '['.repeat(RICH_LIMITS.values + 1), true],
    ['message size', 'a'.repeat(RICH_LIMITS.message+1), true],
  ];
  for (const [label, source, literal] of examples) {
    const result = coldClock(() => prepare(source));
    assert.equal(!!result.literalOnly, literal, label);
    assert.equal(result.content, source);
    assert.equal(result.records.size, 0);
  }
});

test('short source with rich grammar still reaches each existing adapter', () => {
  const samples = [
    ['<card><text>hi</text></card>', 'component'],
    ['{@body const amount = 2}<text>{amount}</text>', 'local-widget'],
    ['<MemoryCite/>', 'export-block'],
    ['<grok:render card_id="demo" card_type="citation_card"><argument name="citation_id">0</argument></grok:render>', 'grok'],
    ['<CodeBlock language="text">\nraw\n</CodeBlock>', 'export-block'],
    ['<WritingBlock variant="document">\n*Hi*\n</WritingBlock>', 'export-block'],
    ['::browser-complete{title="done"}', 'export-block'],
    ['::page-preview{page_id="page_sample"}', 'page-preview'],
    ['citeturn0search0', 'native-citation'],
    ['genui{"citation":"turn0search0"}', 'component'],
    ['[](grok_render_citation_card_json={"cardIds":["demo"]})', 'grok'],
    ['```chartjs\n{"type":"line","data":{"labels":["A"],"datasets":[{"data":[2]}]}}\n```', 'grok'],
    ['~~~xaitask\n{"name":"Sample reminder","prompt":"Archived text","cadence":"daily"}\n~~~', 'grok'],
    ['<card broken="x"/>','inert-source'],
  ];
  for (const [source, kind] of samples) {
    const saved = [...prepare(source).records.values()];
    assert.equal(saved.length, 1, source);
    assert.equal(saved[0].kind, kind, source);
  }
});

test('protected code, images, math and disabled candidate syntax retain existing token and deadline checks', () => {
  for (const source of [
    '`<card/>`', '```xml\n<card/>\n```', '![picture](https://example.org/p.png)',
    '$x_<card/>$', '\\(<card/>\\)', '\\<card/>', '<span>archived</span>',
    '[](grok_render_missing)', '~~~xaitask\nempty\n~~~', '> blockquote',
  ]) {
    assert.equal(!!coldClock(() => prepare(source)).literalOnly, true, source);
  }
  for (const source of ['`<card/>`', '```xml\n<card/>\n```', '\\(<card/>\\)', '\\<card/>']) {
    const prepared=prepare(source);
    assert.equal(prepared.records.size,0,source);
    assert.equal(prepared.content,source);
  }
});

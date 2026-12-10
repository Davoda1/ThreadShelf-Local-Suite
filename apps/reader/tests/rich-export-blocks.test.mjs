import assert from 'node:assert/strict';
import test from 'node:test';
import { marked } from 'marked';
import { prepareRichMarkdown } from '../src/reader/rich-parser.js';
import { renderExportBlock } from '../src/reader/rich-export-blocks.js';

const records = text => [...prepareRichMarkdown(text).records.values()];
const code = '<CodeBlock language="powershell">Write-Output "$amount"</CodeBlock>';
const writing = '<WritingBlock id="8" variant="document"># Heading\n\n**Text**</WritingBlock>';
const status = '::browser-complete{title="Reviewed the archive"}';
const memory = '<MemoryCite />';

test('saved wrappers keep exact source, block position and neighboring message text', () => {
  const input = ['Before', code, writing, status, 'A final sentence. ' + memory].join('\n\n');
  const output = prepareRichMarkdown(input), nodes = [...output.records.values()];
  assert.deepEqual(nodes.map(n => n.type), ['code', 'document', 'status', 'memory']);
  assert.deepEqual(nodes.map(n => n.source), [code, writing, status, memory]);
  assert.deepEqual(nodes.map(n => n.inline), [false, false, false, true]);
  assert.equal(nodes[0].language, 'powershell');
  assert.equal(nodes[0].text, 'Write-Output "$amount"');
  assert.equal(nodes[1].text, '# Heading\n\n**Text**');
  assert.equal(nodes[2].text, 'Reviewed the archive');
  assert.ok(output.content.includes('Before') && output.content.includes('A final sentence.'));
  assert.equal(records('<WritingBlock variant="document" id="2">x</WritingBlock>')[0].text, 'x');
  assert.equal(records(memory + memory).length, 2);
});

test('wrapper examples in code, escapes, Markdown links and unrelated HTML stay literal', () => {
  for (const s of [code, writing, status, memory]) {
    for (const sample of [
      '```markdown\n' + s + '\n```',
      '~~~\n' + s + '\n~~~',
      '`' + s.replaceAll('\n', ' ') + '`',
      s.split('\n').map(line => '    ' + line).join('\n'),
      '\\' + s, '<pre>\n' + s + '\n</pre>',
      '<div>Wrapped\n\n' + s + '\n</div>',
    ]) assert.deepEqual(records(sample), [], sample);
  }
  assert.deepEqual(records('[' + memory + '](https://example.org)'), []);
  assert.deepEqual(records('<div>Example\n\n<CodeBlock language="text">unclosed\n</div>\n\n<box>Sibling</box>').map(n => n.tag), ['box']);
  assert.equal(records('Mention ' + code).length, 0);
  assert.equal(records('Inline ' + status).length, 0);
  assert.equal(records(status + ' unexplained suffix').length, 0);
  assert.equal(records('<box>Neighbor</box>\n\n' + code).length, 2);
  assert.deepEqual(records('<WritingBlock variant="document">Incomplete\n\n<box>Neighbor</box>').map(n => n.tag), ['box']);
});

test('a document keeps Markdown examples which quote its own closing tag', () => {
  const body = '# Example\n\n```text\n</WritingBlock>\n```\n\nMore text';
  const source = '<WritingBlock variant="document">' + body + '</WritingBlock>';
  assert.equal(records(source)[0].text, body);
  assert.deepEqual(marked.lexer(body).filter(t=>t.type==='code').map(t=>t.text), ['</WritingBlock>']);
});

test('unsupported wrapper attributes and malformed forms retain the source', () => {
  for (const s of [
    '<CodeBlock language="text" language="lua">x</CodeBlock>',
    '<CodeBlock language="bad/tag">x</CodeBlock>',
    '<WritingBlock variant="unknown" id="1">x</WritingBlock>',
    '<WritingBlock variant="document" extra="value"><box>Saved</box></WritingBlock>',
    '<WritingBlock variant="document">Missing end',
    '<MemoryCite id="unknown"/>',
    '::browser-complete{unknown="x"}',
  ]) {
    const result = prepareRichMarkdown(s);
    assert.equal(result.records.size, 0, s);
    assert.equal(result.content, s);
  }
});

test('wrapped code preserves every trailing newline and never becomes an authored Markdown fence', () => {
  const body = '~~~\n<box>literal</box>\n```\n\\(x+y\\)\n\n';
  const node = records('<CodeBlock language="powershell">' + body + '</CodeBlock>')[0];
  const doc = { createElement(name) { assert.equal(name, 'template'); return { content: {} }; } };
  const rendered = [];
  renderExportBlock(node, { document: doc, renderCode(text, language) { rendered.push({text, language}); return ''; } });
  assert.deepEqual(rendered, [{text:body, language:'powershell'}]);
});

test('mixed archive line endings retain literal code and exact neighboring rich records', () => {
  const fenced = '```text\r\n<box>literal A</box>\r<box>literal B</box>\n```';
  const indented = '    <box>indented A</box>\r\n    <box>indented B</box>';
  const wrapped = '<CodeBlock language="text">first\r\nsecond\rthird\n</CodeBlock>';
  const sibling = '<box><text>after the fence</text></box>';
  const source = ['before\rnew line',fenced,indented,wrapped,sibling].join('\r\n\n');
  const prepared = prepareRichMarkdown(source);
  const items = [...prepared.records.values()];
  assert.deepEqual(items.map(item=>item.source), [wrapped,sibling]);
  assert.equal(items[0].text, 'first\r\nsecond\rthird\n');
  assert.ok(prepared.content.includes(fenced) && prepared.content.includes(indented));
});

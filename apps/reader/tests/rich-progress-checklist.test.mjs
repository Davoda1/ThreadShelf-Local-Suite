import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareRichMarkdown} from '../src/reader/rich-parser.js';

const source = readFileSync(new URL('./fixtures/saved-progress-checklist.txt', import.meta.url), 'utf8').trimEnd();
const records = text => [...prepareRichMarkdown(text).records.values()];

test('bounded progress checklist retains the saved names, descriptions and empty selection', () => {
  const [form] = records(source);
  assert.equal(form.kind, 'archived-form');
  assert.equal(form.source, source);
  assert.equal(form.model.presentation, 'progress');
  assert.deepEqual(form.model.checked, []);
  assert.equal(form.model.rows.length, 7);
  assert.equal(form.model.rows[0].title, 'Proof scan');
  assert.equal(form.model.rows[6].detail, 'Record approval before starting the print run.');
});

test('consistently renamed bindings and equivalent spacing preserve the same model', () => {
  const renames = {proofs:'items', proof:'item', inspected:'approved', setInspected:'setApproved',
    index:'k', selected:'newValue', previous:'entries', entry:'candidate'};
  const renamed = source.replace(/"[^"]*"|\b\w+\b/g, word => renames[word] ?? word)
    .replace('approved.length / items.length * 100', '  approved . length / items . length * 100  ');
  assert.deepEqual(records(renamed)[0].model, records(source)[0].model);
  const [initial] = records(renamed.replace('DIL.useState([])', 'DIL.useState([0,5])'));
  assert.deepEqual(initial.model.checked, [0,5]);
});

test('inconsistent checklist expressions, unsupported behavior or invalid selection remain source', () => {
  for (const [from,to] of [
    ['inspected.includes(index)', 'inspected.includes(proof)'],
    ['...previous, index', '...previous, 0'],
    ['entry !== index', 'entry === index'],
    ['entry !== index', 'entry !== index || true'],
    ['previous.filter(entry', 'previous.map(entry'],
    ['setInspected(previous', 'otherSetter(previous'],
    ['previous => selected', 'selected => selected'],
    ['previous.filter(entry => entry !== index)', 'previous.filter(index => index !== index)'],
    ['inspected.length / proofs.length * 100', 'inspected.length / proofs.length * 90'],
    ['key={index}', 'disabled key={index}'],
    ['key={index}', 'key="{index}"'],
    ['height="6px"', 'height="arbitrary"'],
    ['DIL.useState([])', 'DIL.useState([1,1])'],
    ['DIL.useState([])', 'DIL.useState([7])'],
    ['**{proof.name}**','**{proof.other}**']
  ]) {
    const changed = source.replace(from,to);
    assert.notEqual(changed,source);
    const result = prepareRichMarkdown(changed);
    assert.equal(result.records.size, 0, from);
    assert.equal(result.content, changed);
  }
});

test('complete checklist source stays literal inside fenced and indented code', () => {
  for (const ending of ['\n','\r\n','\r']) {
    const lines = source.split(/\r\n?|\n/);
    const fenced = '```text\n'+lines.join(ending)+'\r\n```';
    for (const code of [fenced, lines.map(line=>'    '+line).join(ending)]) {
      const result = prepareRichMarkdown(code);
      assert.deepEqual([...result.records.values()], []);
      assert.equal(result.content, code);
    }
  }
});

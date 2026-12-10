const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function parser({delayed = false, random = require('node:crypto').webcrypto} = {}) {
  const root = path.join(__dirname, '..');
  const page = vm.createContext({crypto:random, URL, atob});
  page.window = page;
  vm.runInContext(fs.readFileSync(path.join(root,'vendor/marked.umd.js'),'utf8'),page);
  // Deterministically model an expensive cold GFM pass in a software-rendered guest.
  vm.runInContext(`
    const lex = window.marked.lexer;
    let now = 0;
    Date.now = () => ${delayed ? '(now += 301)' : 'now'};
    window.marked = {...window.marked, lexer(...args) { now += 301; return lex(...args); }};
  `,page);
  vm.runInContext(fs.readFileSync(path.join(root,'vendor/reader-rich.js'),'utf8'),page);
  return (text) => page.TSARich.Parser.prepareRichMarkdown(text,{preserveRejected:true});
}
const marker = 'genui{"chart":{"labels":["April","May"],"values":[1,2]}}';
test('bounded native widget paragraphs avoid a redundant cold GFM pass',()=>{
  const result = parser()(['## Tide chart', 'Names use `utc`.', marker,
    '## Reference', 'A short note. '+marker].join('\n\n'));
  assert.equal(result.literalOnly,undefined);
  assert.equal(result.records.size,2);
  assert.deepEqual([...result.records.values()].map(node=>node.source),[marker,marker]);
});
test('ambiguous Markdown still uses the protected lexer and its wall-time limit',()=>{
  for (const text of ['` '+marker+' `','> '+marker,'    '+marker,'- item\n\n  '+marker,
    '```text\n'+marker+'\n```','[note '+marker+'](https://notes.example.test)',
    '<code>'+marker+'</code>', 'https://notes.example.test/a '+marker, '\\'+marker]) {
    const result=parser()(text);
    assert.equal(result.literalOnly,true,text);
    assert.equal(result.records.size,0,text);
  }
});

const token = (family, data) => '' + family + '' + data + '';
const citation = token('genui','{"citation":{"ref":"turn7view2"}}');
test('proved native records and plain table Markdown survive elapsed scheduling gaps', () => {
  const events = [];
  const random = {getRandomValues(words) {
    events.push(words.length);
    for (let i = 0; i < words.length; i++) words[i] = i + 1;
    return words;
  }};
  const parse = parser({delayed:true, random});
  const text = ['## Sources', '**Read** [the guide](https://source.example/guide) '+citation,
    '| Group | Ref |\n|---|---|\n| North | '+citation+' |', 'A '+marker].join('\n\n');
  const result = parse(text);
  assert.deepEqual(events,[12]);
  assert.equal(result.literalOnly,undefined);
  assert.equal(result.records.size,3);
  assert.equal(result.stats.fragments,3);
  const originals = [...result.records.values()].map(r=>r.source);
  assert.deepEqual(originals,[citation,citation,marker]);
  const ids = [...result.records.keys()];
  assert.ok(ids.every(id=>/^TSRICH[0-9a-f]{32}END$/.test(id)));
  assert.equal(new Set(ids).size,3);
  const plain = '| Location | Note |\n|---|---|\n| [Website](https://example.test/) | **Open** |';
  assert.equal(parse(plain).content,plain);
  assert.equal(parse(plain).literalOnly,undefined);
});
test('strong resource, syntax and protected-Markdown rejections retain the timed fallback', () => {
  const parse = parser({delayed:true});
  const rows = Array(14).fill('| a | b | c | d | e |').join('\n');
  for (const raw of [
    token('genui','{"a":1,"a":2}'), token('genui','{"nested":{"prototype":0}}'),
    token('genui','{"__proto__":1}'), token('genui','{"broken":}'),
    token('genui','{"n":'+ '['.repeat(25)+'0'+']'.repeat(25)+'}'),
    token('genui','{"a":['+Array(513).fill(0).join(',')+']}'),
    token('genui','{"n":1e999}'), token('genui','{"x":"'+'a'.repeat(2050)+'"}'),
    marker+'\n\n'+ 'x'.repeat(8200), Array(33).fill(marker).join('\n\n'),
    marker+'\n\n'+rows, '    '+marker, '[link '+marker+'](https://example.test/)',
    '**open '+marker+' close**', '`before '+marker+' after`', '![photo]('+marker+')'
  ]) {
    assert.equal(parse(raw).literalOnly,true,raw.slice(0,90));
  }
});
test('bounded JSON table admission counts fully delimited cells and rejects an oversized padded table', () => {
  const parse = parser({delayed:true});
  const fence = '```json\n{"a":1}\n```';
  const row = '| c | d | e | f |';
  const small = Array(12).fill(row).join('\n')+'\n\n'+fence;
  const large = Array(17).fill(row).join('\n')+'\n\n'+fence;
  assert.equal(parse(small).literalOnly,undefined);
  assert.equal(parse(small).content,small);
  assert.equal(parse(large).literalOnly,true);
});

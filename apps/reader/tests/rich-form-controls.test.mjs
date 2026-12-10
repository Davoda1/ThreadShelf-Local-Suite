import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareRichMarkdown} from '../src/reader/rich-parser.js';

const fixture = name => readFileSync(new URL('./fixtures/saved-'+name+'.txt', import.meta.url), 'utf8').trimEnd();
const checklist = fixture('checklist'), scorecard = fixture('scorecard');
function prepared(source) { return [...prepareRichMarkdown(source).records.values()]; }

test('saved checklist and scorecard keep their own rows, initial values and column names', () => {
  const [list,score]=prepared(checklist+'\n\n'+scorecard).map(n=>n.model);
  assert.equal(list.form,'checklist');
  assert.deepEqual(list.checked,[1]); assert.equal(list.rows[2].title,'File cards');
  assert.equal(score.form,'scorecard'); assert.deepEqual(score.names,['North','South']);
  assert.deepEqual(score.scores,[[1,0],[0,2]]); assert.equal(score.copyTitle,'Card comparison report');
});

test('an unfamiliar behavior or incomplete layout keeps the entire original readable', () => {
  for (const source of [
    checklist.replace('old.filter(x=>x!==i)','old.filter(x=>x===i)'),
    checklist.replace('<checkbox ','<checkbox disabled '),
    checklist.replace('<checkbox ','<checkbox hidden '),
    checklist.replace('DIL.useState([1])','DIL.useState([4])'),
    checklist.replace('**Card checklist**','**Card checklist** <text>Extra field</text>'),
    scorecard.replace('Math.max(0,v-1)','Math.max(0,v-2)'),
    scorecard.replace('[[1,0],[0,2]]','[[3,0],[0,2]]'),
    scorecard.replace(' / 100',' / 50'),
    scorecard.replace('South ${scores[i][1]}','North ${scores[i][1]}'),
  ]) {
    const r=prepareRichMarkdown(source);
    assert.equal(r.records.size,0); assert.equal(r.content,source);
  }
});

test('form-shaped examples stay literal in Markdown fences and indentation', () => {
  for (const ending of ['\n','\r\n','\r']) {
    const fenced = '```text\n'+scorecard.split(/\r\n?|\n/).join(ending)+'\r\n```';
    const indented = checklist.split(/\r\n?|\n/).map(line=>'    '+line).join(ending);
    for (const code of [fenced, indented]) {
      const result = prepareRichMarkdown(code);
      assert.equal(result.records.size,0);
      assert.equal(result.content,code);
    }
  }
});

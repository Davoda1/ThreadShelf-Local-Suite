import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cases,components,icons,widgetLabels,grokLabels,operations,grokTags,htmlTags,stylePairs,binaryOps} from './fixtures/saved-rich-coverage.mjs';
import {resolveOfficialIcon} from '../src/reader/official-icons.js';
import {SAFE_HTML_TAGS} from '../src/reader/safe-html.js';
import {prepareRichMarkdown} from '../src/reader/rich-parser.js';

const source=name=>readFileSync(new URL('../src/reader/'+name,import.meta.url),'utf8');
function registered(file,constant,mode){
  const start=file.indexOf('const '+constant+' = ');
  assert.notEqual(start,-1,constant+' missing');
  const body=file.slice(start,file.indexOf(');',start)+1);
  const keys=mode==='set'?[...body.matchAll(/'([^']+)'/g)].map(m=>m[1]):
    [...body.matchAll(/(?:\{|,)\s*(\w+):\s*'/g)].map(m=>m[1]);
  return keys.sort();
}
const parser=source('rich-parser.js'),rich=source('rich-renderer.js'),grok=source('grok-renderer.js');
test('paired Reader regression corpus tracks the production registration lists',()=>{
  for(const [file,key,mode,names] of [
    [parser,'TAGS','set',components],
    [rich,'WIDGET_LABELS','map',Object.keys(widgetLabels)],[grok,'TAGS','set',grokTags],
    [grok,'OPERATIONS','map',Object.keys(operations)],[grok,'LABELS','map',Object.keys(grokLabels)],
  ])assert.deepEqual(registered(file,key,mode),[...names].sort(),key);
  for (const name of icons) assert.ok(resolveOfficialIcon(name), 'Previously supported icon: '+name);
  for(const [group,names] of [['icon',icons],['archived-widget',Object.keys(widgetLabels)],['grok-tag',[...grokTags,'citation-url']],['grok-family',Object.keys(grokLabels)],['grok-operation',Object.keys(operations)]]){
    assert.deepEqual([...new Set(cases.filter(entry=>entry.group===group).map(entry=>entry.type))].sort(),[...names].sort(),group);
  }
});
test('HTML and expression scenarios track the safe HTML grammar and bounded binary operators',()=>{
  assert.deepEqual([...SAFE_HTML_TAGS].sort(),[...htmlTags].sort());
  const styles=source('safe-html.js').split('export function sanitizeInlineStyle')[1].split('function safeLink')[0];
  const styleNames=[...styles.matchAll(/case '([^']+)':/g)].map(m=>m[1]);
  assert.deepEqual(styleNames.sort(),Object.keys(stylePairs).sort());
  const precedence=source('rich-expressions.js').match(/const precedence = \{([^}]+)\}/)[1];
  const ops=[...precedence.matchAll(/'([^']+)':/g)].map(m=>m[1]);
  assert.deepEqual(ops.sort(),[...binaryOps].sort());
  for(const name of binaryOps)assert.equal(cases.filter(c=>c.group==='expression'&&c.type===name).length,2,name);
});
test('every rich format scenario has two independently populated inputs and scoped DOM expectations',()=>{
  const pairs=Map.groupBy(cases,c=>c.group+'/'+c.type);
  assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
  for(const [type,pair] of pairs){
    assert.deepEqual(pair.map(f=>f.i),[0,1],type);
    assert.notDeepEqual([pair[0].source,pair[0].metadata],[pair[1].source,pair[1].metadata],type);
    assert.ok(pair.every(f=>f.expect.length),type);
  }
});
test('both example sets reach every rich component tag through the archive parser',()=>{
  for(const i of [0,1]){
    const found=new Set();
    for(const c of cases.filter(c=>c.i===i && ['component','icon','chart'].includes(c.group))){
      const visit=node=>{if(node.tag)found.add(node.tag);for(const child of node.children||[])visit(child);};
      for(const node of prepareRichMarkdown(c.source).records.values())visit(node);
    }
    for(const tag of components)assert.ok(found.has(tag),'sample '+(i+1)+' did not parse '+tag);
  }
});
test('every Grok operation, envelope and saved family preserves both raw examples',()=>{
  for(const c of cases.filter(c=>c.group.startsWith('grok-'))){
    const records=[...prepareRichMarkdown(c.source).records.values()];
    assert.equal(records.length,1,c.id);assert.equal(records[0].source,c.source,c.id);assert.equal(records[0].kind,'grok',c.id);
    if(c.group==='grok-family')assert.equal(records[0].family,c.type,c.id);
    if(c.group==='grok-operation')assert.equal(records[0].family,operations[c.type],c.id);
    if(c.group==='grok-tag'&&grokTags.includes(c.type))assert.equal(records[0].tag,c.type,c.id);
  }
});


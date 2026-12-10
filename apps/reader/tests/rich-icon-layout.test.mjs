import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRichSpan, parseLocalWidgetSource, evaluateLocalWidget, prepareRichMarkdown} from '../src/reader/rich-parser.js';

const records = source => [...prepareRichMarkdown(source, {preserveRejected:true}).records.values()];
const cells = row => row.children.filter(node => node.tag === 'table-cell');

test('typed tables with merged cells, local loops and Markdown keep source order', () => {
  const head = '<table-row><table-cell colSpan=2 align="center">**Hours**</table-cell></table-row>';
  const body = '{#each [{a:"West",values:[0,3]}, {a:"East",values:[7]}] as r}{#each r.values as v,i}<table-row>{#if i === 0}<table-cell rowSpan=2>{r.a}</table-cell>{/if}<table-cell>{#if !v}closed{:else if v < 5}early{:else}late{/if}</table-cell></table-row>{/each}{/each}';
  const source = '<table>'+head+body+'</table>';
  const table = parseRichSpan(source);
  assert.equal(table.source, source);
  assert.deepEqual(cells(table.children[0]).map(n=>[n.attrs.colSpan,n.children[0].text]), [[2,'**Hours**']]);
  assert.deepEqual(table.children.slice(1).map(r=>cells(r).map(c=>c.children[0].text)), [['West','closed'],['early'],['East','late']]);
  for (const other of ['<table><tr><td>Plain HTML</td></tr></table>', '`'+source+'`', '~~~html\n'+source+'\n~~~', '| Item |\n|---|\n| plain |']) {
    const output = prepareRichMarkdown(other);
    assert.equal(output.records.size,0); assert.equal(output.content,other);
  }
});

test('responsive columns, track lists, axis padding and literal paint use typed values', () => {
  const s = '<grid columns={{default:1,sm:null,md:["8rem","1fr"]}}/>';
  assert.throws(()=>parseRichSpan(s), SyntaxError);
  const grid = parseRichSpan(s.replace('8rem','64px').replace('/>',' rows={["auto","2fr"]} rowGap={{default:0,sm:"10px"}} columnGap={2}><grid-item colSpan=2><box padding={{y:2,top:0,x:"3px"}} background="#abcd"><text color="rgb(1, 80, 255)">OK</text></box></grid-item></grid>'));
  assert.deepEqual({...grid.attrs.columns},{default:1,md:['64px','1fr']});
  assert.deepEqual(grid.attrs.rows,['auto','2fr']);
  assert.deepEqual({...grid.attrs.rowGap},{default:0,sm:'10px'});
  const item = grid.children[0], box = item.children[0];
  assert.equal(item.attrs.colSpan,2); assert.deepEqual(box.attrs.padding,{y:2,top:0,x:'3px'});
  assert.equal(box.children[0].attrs.color,'rgb(1, 80, 255)');
});

test('stateful text, checkbox and buttons re-evaluate through declared typed setters', () => {
  const source = '{@body const [count,setCount]=DIL.useState(0);}\n{@body const [name,setName]=DIL.useState("A");}\n{@body const [show,setShow]=DIL.useState(true);}\n<box><button onClick={()=>setCount(count+1)}>More {count}</button><input value={name} onChange={(v)=>setName(v)}/><textarea value={name} onChange={setName}/><checkbox label="Visible" checked={show} onChange={setShow}/>{#if show}<text>{name}</text>{/if}<button block onClick={()=>GenUI.openUrl("old")}>Original</button></box>';
  const model = parseLocalWidgetSource(source);
  const [button, input, area, check, text, passive] = model.children[0].children;
  assert.equal(button.attrs.nextValue,1); assert.equal(button.attrs.stateKey,'count');
  assert.deepEqual([input.attrs.stateKey,area.attrs.value,check.attrs.checked,text.children[0].text],['name','A',true,'A']);
  assert.equal(passive.kind,'archived-action');
  assert.equal(records(source)[0].source,source);
  const [changed] = evaluateLocalWidget(model,{count:3,name:'<text>inert</text>',show:false});
  assert.deepEqual(changed.children.map(n=>n.tag || n.kind),['button','input','textarea','checkbox','archived-action']);
  assert.equal(changed.children[0].attrs.nextValue,4); assert.equal(changed.children[1].attrs.value,'<text>inert</text>');
  assert.equal(model.source,source); assert.equal(model.children[0].children[0].attrs.nextValue,1);
  assert.throws(()=>evaluateLocalWidget(model,{name:42}));
  assert.throws(()=>evaluateLocalWidget(model,{count:1e7}));
  assert.throws(()=>parseLocalWidgetSource(source.replace('setName(v)','setCount(v)')));
  const root = '{@body const [name,setName]=DIL.useState("A");}<input value={name} onChange={setName}/>';
  assert.equal(parseLocalWidgetSource(root).children[0].attrs.stateKey,'name');
  assert.equal(prepareRichMarkdown('`<input value={name} onChange={setName}/>`').records.size,0);
});

test('invalid shape, exceeded budgets and unknown properties preserve the next valid sibling', () => {
  for (const source of [
    '<grid columns={{sm:2}}/>', '<grid columns={{default:1,other:2}}/>', '<grid rows={["url(x)"]}/>',
    '<grid-item colSpan=13/>', '<box padding={{x:17}}/>', '<box padding={{all:2}}/>',
    '<text color="rgb(1,2,256)"/>','<text color="rgba(1,2,3,2)"/>','<box background="var(--outside)"/>',
    '<table><table-row><text>Wrong child</text></table-row></table>',
    '<box>{#if [1]}bad{/if}</box>','<box>{#if true}a{:else}b{:else}c{/if}</box>',
    '<box>{#each Array.from({length:100}) as a}{#each Array.from({length:100}) as b}<text>row</text>{/each}{/each}</box>',
  ]) {
    assert.throws(()=>parseRichSpan(source),SyntaxError,source);
    const next = '<caption>Still visible</caption>';
    const [fallback,sibling] = records(source+'\n\n'+next);
    assert.equal(fallback.source,source); assert.equal(sibling?.source,next,source);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseRichSpan, prepareRichMarkdown} from '../src/reader/rich-parser.js';
import {renderRichNode, placeBoundRichImages} from '../src/reader/rich-renderer.js';
import {createRichContextResolver} from '../src/reader/rich-context.js';
import {normalizeSavedRasterAssets, SAVED_RASTER_LIMITS} from '../src/reader/saved-raster-assets.js';

function context(records, sameTurn = true) {
  const raw = {mapping:{node:{message:{id:'message', metadata:{content_references:records}}}}};
  return createRichContextResolver({raw})({source_node_id:'node', source_message_id:sameTurn ? 'message' : 'other'});
}
const document = {
  createTextNode: textContent => ({textContent}),
  createElement: tag => ({
    tag, style:{}, children:[], dataset:{}, classList:{add(){}},
    append(...children) { this.children.push(...children); },
    setAttribute(key, value) { this[key] = value; },
  }),
};
const options = current => ({document, context:current, t:label => label});
const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOGpG/EAAAAASUVORK5CYII=';

test('bare spacing, grid columns, alignment, strikethrough and nested Markdown work across unrelated layouts', () => {
  for (const [columns, gap, align] of [[2, 1, 'baseline'], [4, 8, 'end']]) {
    const body = '<text lineThrough={true}>**Prior** price</text><text lineThrough={false}>New price</text>';
    for (const source of [
      `<grid columns=${columns} gap=${gap}><grid-item><row align=${align}>${body}</row></grid-item></grid>`,
      `<grid columns={${columns}} gap="${gap}"><grid-item><row align="${align}">${body}</row></grid-item></grid>`,
    ]) {
      const grid = parseRichSpan(source), row = grid.children[0].children[0];
      assert.equal(grid.attrs.columns, columns); assert.equal(grid.attrs.gap, gap);
      assert.equal(row.attrs.align, align); assert.equal(row.children[0].attrs.lineThrough, true);
      assert.equal(row.children[0].children[0].text, '**Prior** price'); assert.equal(row.children[1].attrs.lineThrough, false);
    }
  }
  for (const bad of ['<grid columns=0/>', '<grid columns=13/>', '<box gap=17/>', '<row align=wrong/>',
    '<text lineThrough="anything"/>', '<grid columns=1+1/>', '<box gap=999999999999999999999999999999999999999999999999999999999999999999/>']) {
    assert.throws(() => parseRichSpan(bad), bad);
    const next = '<row align=start>Intact</row>';
    assert.deepEqual([...prepareRichMarkdown(bad+'\n\n'+next, {preserveRejected:true}).records.values()].map(n=>n.source), [bad,next]);
  }
});

test('links resolve exact saved message identities and preserve their children on missing, ambiguous and unsafe records', () => {
  for (const [id,label] of [['turn17view2', 'First label'], ['turn8search11', 'Second label']]) {
    const link = parseRichSpan(`<Link url={${id}.url.uri}>${label}</Link>`);
    const record = {type:'webpage',ref_id:id,title:'Saved title',url:'https://example.test/'+id};
    const bound = renderRichNode(link, options(context([record])));
    assert.equal(bound.tag,'a'); assert.equal(bound.href,record.url); assert.equal(bound.textContent,label);
    for (const unavailable of [context([]),context([record],false),context([record,{...record,url:'https://example.test/other'}]),
      context([{...record,url:'file:///local'}]),context([{...record,ref_id:id+'0'}])]) {
      const span = renderRichNode(link,options(unavailable));
      assert.equal(span.tag,'span'); assert.equal(span.href,undefined); assert.equal(span.textContent,label);
      assert.match(span['aria-label'], /Source unavailable/);
    }
  }
  assert.throws(() => parseRichSpan('<Link url={turn17view2.url.missing}>Missing</Link>'));
});

test('a validated image binds exact refs, aliases and unique queries, with finite repeated placements', () => {
  for (const field of ['ref','ref_id']) {
    const assets = normalizeSavedRasterAssets([{url:gif,query:'saved query',[field]:'saved-image'}, {url:gif,ref:'alias'}]);
    const slot = dataset => ({dataset,style:{},replaceWith(view){this.view=view;}});
    const byRef = Array.from({length:20},()=>slot({richImageRef:'saved-image'}));
    const alias = slot({richImageRef:'alias'}), missing = slot({richImageRef:'not-saved'}), query = slot({richImageQuery:'saved query'});
    const root = {ownerDocument:document,querySelectorAll: selector => selector.includes('-query') ? [query] : [alias, missing, ...byRef]};
    const used = placeBoundRichImages(root, assets.images, image => image.url);
    assert.equal(used.size,1); assert.equal(alias.view.children[0],gif); assert.equal(query.view.children[0],gif);
    assert.equal(missing.view,undefined);
    assert.equal(byRef.filter(s=>s.view).length,SAVED_RASTER_LIMITS.images-2);
    const conflicted = normalizeSavedRasterAssets([{url:gif,[field]:'collision'}, {url:png,[field]:'collision'}]);
    assert.equal(conflicted.images.length,2);
    assert.ok(conflicted.images.every(image=>image.refs===undefined));
  }
  const hostile = {get url(){throw new Error('unexpected accessor');}, ref:'saved-image'};
  assert.deepEqual(normalizeSavedRasterAssets([hostile]),{images:[],unavailable:true});
});

test('product layouts bind only the recorded message product and render missing fields as unavailable', () => {
  for (const [id,price,count] of [['turn11product1','6 EUR',0],['turn82product7','100 HUF',32]]) {
    const source = `<row align=start><AsyncImage ref="${id}" fit="contain"/><box gap=1><Entity ref="${id}" value={${id}.title}/><title>{${id}.displayed_price}</title><caption>{${id}.merchant} · {${id}.rating} ({${id}.review_count})</caption></box></row>`;
    const row=parseRichSpan(source), [entity,title,caption]=row.children[1].children;
    const data={cite:id,title:'Saved item',price,merchants:'Merchant',rating:4.5,num_reviews:count};
    const record={type:'products',products:[data]}, current=options(context([record]));
    assert.equal(renderRichNode(entity,current).textContent,'Saved item');
    assert.equal(renderRichNode(title.children[0],current).textContent,price);
    assert.deepEqual(caption.children.filter(n=>n.kind==='product-field').map(n=>renderRichNode(n,current).textContent),['Merchant','4.5',String(count)]);
    for (const missing of [context([]),context([record],false), context([{type:'products',products:[data,{...data,price:'Another price'}]}])]) {
      assert.equal(renderRichNode(entity,options(missing)).textContent,'Unavailable');
      assert.equal(renderRichNode(title.children[0],options(missing)).textContent,'Unavailable');
    }
    assert.throws(()=>parseRichSpan(`<Entity ref="turn93product0" value={${id}.title}/>`));
    assert.throws(()=>parseRichSpan(`<title>{${id}.unrecognized}</title>`));
  }
});

test('localized numeric presentations and percentages accept purely local finite data', () => {
  for (const locale of ['en-US','de-DE']) {
    const source = '<card>{#each [{n:1500},{n:3000}] as item}<text>{item.n.toLocaleString("'+locale+'")}</text><box width={`${item.n/3000*100}%`}/>{/each}</card>';
    const [first, firstBar, second, secondBar] = parseRichSpan(source).children;
    assert.equal(first.children[0].text,new Intl.NumberFormat(locale).format(1500)); assert.equal(firstBar.attrs.width,'50%');
    assert.equal(second.children[0].text,new Intl.NumberFormat(locale).format(3000)); assert.equal(secondBar.attrs.width,'100%');
  }
  for(const invalid of ['"x".toLocaleString("en-US")','(1).toLocaleString({})','(1).toLocaleString("en-US",{})']) {
    assert.throws(()=>parseRichSpan('<text>{'+invalid+'}</text>'));
  }
});

test('an archived action stays passive and its surrounding content remains readable', () => {
  for(const callback of ['()=>GenUI.openUrl("sandbox:/missing")','()=>missing("one > two")']) {
    const button='<button block onClick={'+callback+'}>Open saved item</button>';
    const card=parseRichSpan('<card><icon name="file-archive" size="3xl"/>'+button+'<caption>Footer</caption></card>');
    assert.equal(card.children[0].attrs.size,'3xl'); assert.equal(card.children[2].tag,'caption');
    const [action, details]=renderRichNode(card.children[1],options(context([]))).children;
    assert.equal(action.disabled,true); assert.equal(action.textContent,'Open saved item');
    assert.equal(details.children[1].textContent,button);
  }
});

test('saved forms retain their exact boundaries between ordinary Markdown and later layouts', () => {
  for(const name of ['scorecard','checklist']) {
    const fixture=readFileSync(new URL('./fixtures/saved-'+name+'.txt',import.meta.url),'utf8').trim();
    const next='<card><title>Next message section</title></card>';
    const output=prepareRichMarkdown('Prefix.\n\n'+fixture+'\n\nFollowing prose.\n\n'+next,{preserveRejected:true});
    const [form, card]=output.records.values();
    assert.equal(form.kind,'archived-form'); assert.equal(form.model.form,name); assert.equal(form.source,fixture);
    assert.match(output.content,/Following prose\./); assert.equal(card.source,next);
  }
});

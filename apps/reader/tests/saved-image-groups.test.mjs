import assert from 'node:assert/strict';
import test from 'node:test';
import {createRichContextResolver, savedImageGroups} from '../src/reader/rich-context.js';
import {ResourceContexts} from '../src/core/resource-contexts.mjs';

const full = 'https://img.example.test/full.jpg';
const thumb = 'https://img.example.test/thumb.jpg';
const page = 'https://source.example.test/record';
const record = {
  type: 'image_group',
  images: [{image_result: {title: 'Station', content_url: full, thumbnail_url: thumb,
    content_size: {width: 900, height: 600}, url: page}}, {image_result: {title: 'Cropped', thumbnail_url: thumb}}],
};
const source = {
  id: 'message', metadata: {
    content_references: [{type: 'hidden'}, record, {type:'sources_footnote', sources:[
      {url:page, title:'Catalog', attribution:'Library'}, {url:page, title:'Second occurrence'},
      {url:'file:///private.md', title:'Rejected'},
    ]}],
    view_state: {widgets: {'message:1': {layout: 'carousel', aspect_ratio: '5:4', item_width:'175px', images: [], is_loading: true}}},
  },
};
function thread(message = source) {
  return {id:'local-1', turns:[{ai:'Saved text', source_message_id:'message', source_node_id:'node'}],
    raw:{mapping:{node:{message:structuredClone(message)}}}};
}

test('populated records bind independently of a pending widget state and retain explicit source links', () => {
  const t = thread(), original = structuredClone(t);
  const {imageGroups:[group], sourceList, references} = createRichContextResolver(t)(t.turns[0]);
  assert.equal(group.aspectRatio,'5 / 4'); assert.equal(group.itemWidth,175); assert.equal(group.carousel,true);
  assert.equal(group.images.length,2);
  assert.deepEqual(group.images[0], {contentUrl:full, thumbnailUrl:thumb, title:'Station', source:page,
    size:{width:900,height:600}, thumbnailSize:undefined});
  assert.deepEqual(sourceList,[{url:page,title:'Catalog',attribution:'Library'}]);
  assert.equal(Object.keys(references).length,0); assert.deepEqual(t,original);
  t.raw.mapping.node.message.metadata.view_state.widgets = {'other:1': source.metadata.view_state.widgets['message:1']};
  const [noHints] = savedImageGroups(t.raw.mapping.node.message);
  assert.equal(noHints.aspectRatio,''); assert.equal(noHints.carousel,false);
  assert.equal(noHints.images.length,2);
});

test('resource registration grants only actual media URLs from exactly bound turns', () => {
  const t = thread(), contexts = new ResourceContexts(), id = {mode:'local',id:t.id};
  t.raw.mapping.hidden = {message:{id:'unused',metadata:{content_references:[
    {type:'image_group',images:[{image_result:{content_url:'https://img.example.test/unbound'}}]},
  ]}}};
  contexts.register(t,id); const key = contexts.token(id).contextToken;
  for (const url of [full,thumb]) assert.doesNotThrow(()=>contexts.owner(key,url));
  for (const url of [page,'https://img.example.test/unbound']) assert.throws(()=>contexts.owner(key,url));
  t.turns[0].source_message_id = 'different';
  t.turns[0].metadata = {content_references:[structuredClone(record)]};
  contexts.register(t,id);
  assert.equal(createRichContextResolver(t)(t.turns[0]).imageGroups,undefined);
  assert.throws(()=>contexts.owner(key,full)); assert.throws(()=>contexts.owner(key,thumb)); assert.throws(()=>contexts.owner(key,page));
});

test('unsafe image addresses and invalid dimensions stay inert with their saved labels', () => {
  const t = thread();
  const result = t.raw.mapping.node.message.metadata.content_references[1].images[0].image_result;
  for (const bad of ['javascript:void(0)','file:///picture','https:example.test/img','https://user:pass@img.example.test/']) {
    result.content_url = bad; result.thumbnail_url = bad; result.content_size.width = -1;
    const entry = savedImageGroups(t.raw.mapping.node.message)[0].images[0];
    assert.equal(entry.contentUrl,null); assert.equal(entry.thumbnailUrl,null); assert.equal(entry.size,undefined);
    assert.equal(entry.title,'Station');
  }
  const hints = t.raw.mapping.node.message.metadata.view_state.widgets['message:1'];
  hints.aspect_ratio = '5:4;overflow:hidden'; hints.item_width = '99999px';
  const [group] = savedImageGroups(t.raw.mapping.node.message);
  assert.equal(group.aspectRatio,''); assert.equal(group.itemWidth,0);
});

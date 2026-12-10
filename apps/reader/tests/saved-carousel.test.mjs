import test from 'node:test';
import assert from 'node:assert/strict';
import {createRichContextResolver} from '../src/reader/rich-context.js';
import {ResourceContexts} from '../src/core/resource-contexts.mjs';

function makeThread() {
  const mapping = {}, turns = [];
  for (const [name, title, alternate] of [
    ['first', 'Станция 東駅', ''],
    ['second', 'Unreadable \uFFFD label', 'محطة'],
    ['third', '\uFFFD', ''],
  ]) {
    const id = 'message-' + name, node = 'node-' + name;
    const metadata = {
      content_references: [{type: 'image_group', prefix: 'genui', images: [{
        image_ref_id: null, image_search_query: null, image_result: {
          title, alt_text: alternate, content_url: 'https://media.example/' + name,
          url: 'https://catalog.example/' + name, content_size: {width: 750, height: 500},
        },
      }]}],
      view_state: {widgets: {[id + ':0']: {is_loading: true, images: []}}},
    };
    mapping[node] = {message: {id, author: {role: 'assistant'}, metadata}};
    turns.push({ai: 'Recorded text', source_message_id: id, source_node_id: node});
  }
  return {id: 'reimport-fixture', provider: 'openai', turns, raw: {mapping}};
}

for (const shape of ['direct', 'server', 'reimport']) {
  test('bound typed cards, resource authorization and label fidelity in ' + shape + ' records', () => {
    const thread = makeThread();
    if (shape === 'server') thread.raw = {thread: {turns: structuredClone(thread.turns), raw: thread.raw}};
    if (shape === 'reimport') thread.raw = {turns: structuredClone(thread.turns), raw: thread.raw};
    const original = structuredClone(thread);
    const contextFor = createRichContextResolver(thread);
    const resources = new ResourceContexts();
    const identity = {mode: 'local', id: thread.id};
    resources.register(thread, identity);
    const token = resources.token(identity).contextToken;
    const labels = ['Станция 東駅', 'محطة', 'catalog.example'];
    for (const [index, turn] of thread.turns.entries()) {
      const groups = contextFor(turn).imageGroups;
      assert.equal(groups?.length, 1);
      assert.equal(groups[0].images.length, 1);
      const [card] = groups[0].images;
      assert.equal(card.title, labels[index]);
      assert.deepEqual(card.size, {width: 750, height: 500});
      const suffix = ['first', 'second', 'third'][index];
      assert.equal(card.source, 'https://catalog.example/' + suffix);
      assert.equal(card.contentUrl, 'https://media.example/' + suffix);
      assert.doesNotThrow(() => resources.owner(token, card.contentUrl));
      assert.throws(() => resources.owner(token, card.source));
    }
    assert.deepEqual(thread, original);
  });
}

test('reimported contradictory node and duplicate message ids cannot borrow another group', () => {
  const thread = makeThread();
  thread.raw.mapping['duplicate-node'] = {message: structuredClone(thread.raw.mapping['node-first'].message)};
  thread.raw = {turns: structuredClone(thread.turns), raw: thread.raw};
  const resolve = createRichContextResolver(thread);
  const mismatched = {...thread.turns[0], source_node_id: 'node-second'};
  const ambiguous = {...thread.turns[0]};
  delete ambiguous.source_node_id;
  assert.equal(resolve(mismatched).imageGroups, undefined);
  assert.equal(resolve(ambiguous).imageGroups, undefined);
  assert.equal(resolve(thread.turns[0]).imageGroups[0].images[0].contentUrl, 'https://media.example/first');
});

test('unrecognized nested wrappers grant no external media permissions', () => {
  const thread = makeThread();
  thread.raw = {unrelated: {raw: thread.raw}};
  const context = createRichContextResolver(thread)(thread.turns[0]);
  assert.equal(context.imageGroups, undefined);
  const resources = new ResourceContexts(), identity = {mode: 'local', id: thread.id};
  resources.register(thread, identity);
  assert.throws(() => resources.owner(resources.token(identity).contextToken, 'https://media.example/first'));
});

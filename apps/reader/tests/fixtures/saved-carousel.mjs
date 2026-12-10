// Synthetic fixture executed in a DOM realm alongside the production Reader modules.
import {ConversationRenderer} from '../../src/reader/renderer.js';
import {workshop, withColdClock} from './cold-carousel.mjs';
import {turnToMessage} from '../../src/reader/messages.js';
import {createRichContextResolver} from '../../src/reader/rich-context.js';

const payload = JSON.stringify({async_image_group: {query: ['glasswork'], layout: 'carousel', numPerQuery: 1}});
const fence = (text = payload, language = 'json') => '~~~' + language + '\n' + text + '\n~~~';
const marker = '\uE200genui\uE202' + payload + '\uE201';
const wrapped = middle => 'Opening sentence.\n\n' + middle + '\n\n## Following chapter';
const card = i => ({
  image_ref_id: null, image_search_query: null,
  image_result: {
    title: ['工房', '\uFFFDdamaged', 'חדר גדול'][i], url: 'https://catalog.example/object/' + i,
    content_url: i === 2 ? null : 'https://media.example/' + i + '.png',
  },
});
const group = {type: 'image_group', prefix: 'genui', images: [0, 1, 2].map(card)};
const stripSelector = '.rich-saved-image-group';

function check(condition, label) {
  if (!condition) throw new Error(label);
}
async function waitFor(predicate, label) {
  const end = Date.now() + 4000;
  while (!predicate()) {
    if (Date.now() > end) throw new Error(label);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

export async function exerciseCarousels() {
  const host = document.createElement('main');
  document.body.append(host);
  const renderer = new ConversationRenderer(host);
  renderer.setCodePresentation({codeWrap: true, codeLineNumbers: true});
  renderer.setRemoteImages('click');
  let sequence = 0, renders = 0;
  const draw = ({body = wrapped(fence()), records = [group], rawRole = 'assistant',
    displayRole = rawRole, withReasoning = false, view = {is_loading: true, images: []}} = {}) => {
    const id = 'synthetic-gallery-' + ++sequence;
    const metadata = {content_references: records, view_state: {widgets: {[id + ':0']: view}}};
    const turn = {source_message_id: id, source_node_id: 'node-a', source_role: rawRole,
      [displayRole === 'thinking' ? 'thinking' : displayRole === 'user' ? 'user' : 'ai']: body};
    const message = {id, author: {role: rawRole}, content: {content_type: 'text', parts: [body]}, metadata};
    const thread = {title: 'Synthetic workshop', provider: 'openai', turns: [turn], raw: {mapping: {'node-a': {message}}}};
    if (withReasoning) {
      const thinking = {thinking: 'Preparing the answer.', source_role: 'assistant', source_message_id: id, source_node_id: 'node-a'};
      thread.turns.unshift(thinking);
    }
    const original = JSON.stringify(thread), resolve = createRichContextResolver(thread);
    renderer.renderMessages(thread.turns.map((t, index) => ({...turnToMessage(t, index), richContext: resolve(t)})));
    const article = host.querySelector('article:last-of-type');
    check(article.sourceText === body && JSON.stringify(thread) === original, 'Archived source or metadata changed');
    renders++;
    return article.querySelector('.message-content');
  };
  try {
    const cold = withColdClock(() => draw({body: workshop}));
    const coldStrip = cold.querySelector(stripSelector);
    check(coldStrip?.previousElementSibling?.textContent === 'Place the recorded proof sheets here.' &&
      coldStrip.nextElementSibling?.textContent === 'Measurement register', 'Cold render failed to place the gallery or lost ordinary Markdown');
    check(cold.querySelectorAll('tbody tr').length === 12 && !cold.querySelector('.rich-original-source'),
      'Cold render lost the measurement register');
    for (const request of [fence(), marker]) {
      const body = draw({body: wrapped(request)});
      const strips = body.querySelectorAll(stripSelector);
      check(strips.length === 1, 'Expected exactly one group');
      const strip = strips[0], cards = [...strip.querySelectorAll('figure')];
      check(strip.previousElementSibling.textContent === 'Opening sentence.' &&
        strip.nextElementSibling?.textContent === 'Following chapter', 'Wrong carousel position');
      check(!body.querySelector('pre code'), 'Request rendered twice');
      check(cards.length === 3, 'numPerQuery or missing media truncated saved cards');
      check(cards.map(c => c.querySelector('a').pathname).join() === '/object/0,/object/1,/object/2', 'Card order changed');
      check(cards[0].textContent.includes('工房') && cards[2].textContent.includes('חדר גדול'), 'Valid titles changed');
      check(cards[1].querySelector('figcaption').textContent === 'catalog.example', 'Fallback hostname duplicated or damaged');
      check(cards[2].querySelector('[data-image-state="missing"]'), 'Missing image lost its placeholder');
    }
    const anchoredText = wrapped(marker + '\n\n' + fence());
    const offset = anchoredText.indexOf(marker);
    const anchoredGroup = {...group, matched_text: marker, start_idx: offset, end_idx: offset + marker.length};
    const anchored = draw({body: anchoredText, records: [anchoredGroup]});
    check(anchored.querySelector(stripSelector)?.previousElementSibling?.textContent === 'Opening sentence.',
      'Exact saved anchor did not take precedence over a similar code example');
    check(anchored.querySelectorAll(stripSelector).length === 1 &&
      !anchored.querySelector('[data-archive-family="async_image_group"]') && anchored.querySelector('pre code'),
      'Explicit anchor consumed genuine code or duplicated the native marker');
    const conflict = draw({body: anchoredText, records: [anchoredGroup, {...anchoredGroup, images: [card(2)]}]});
    check(conflict.querySelector('[data-archive-family="async_image_group"]') &&
      conflict.querySelectorAll(stripSelector).length === 2, 'Conflicting anchors silently lost independent content');

    const malformedMarker = marker.replace('"carousel"', '"unrecognized-layout"');
    for (const [source, record] of [
      [marker, {...group, matched_text: marker, start_idx: 0, end_idx: marker.length + 1}],
      [malformedMarker, {...group, matched_text: malformedMarker}],
    ]) {
      const body = draw({body: source, records: [record]});
      check(body.querySelector('.rich-archive-source pre')?.textContent === source &&
        body.querySelectorAll(stripSelector).length === 1, 'Invalid anchor consumed saved source');
    }

    draw({withReasoning: true});
    check(host.querySelector('article.thinking')?.sourceText === 'Preparing the answer.', 'Synthetic reasoning lost its own text');
    check(!host.querySelector('article.thinking .rich-saved-image-group') &&
      host.querySelectorAll(stripSelector).length === 1, 'Reasoning duplicated the final assistant gallery');

    const examples = [
      {label: 'no typed evidence', records: [], count: 1},
      {label: 'multiple groups', records: [group, group], count: 1},
      {label: 'multiple requests', body: wrapped(fence() + '\n\n' + fence()), count: 2},
      {label: 'blockquote', body: wrapped(fence().split('\n').map(line => '> ' + line).join('\n')), count: 1},
      {label: 'nested list item', body: wrapped('- item\n\n' + fence().split('\n').map(line => '  ' + line).join('\n')), count: 1},
      {label: 'untagged fence', body: wrapped(fence(payload, '')), count: 1},
      {label: 'JavaScript fence', body: wrapped(fence(payload, 'javascript')), count: 1},
      {label: 'standalone JSON', body: payload, count: 1},
      {label: 'unknown property', body: wrapped(fence(payload.replace('"carousel"', '"carousel","custom":true'))), count: 1},
      {label: 'authored JSON', body: wrapped(fence('{"query": [1, 2]}')), count: 1},
      {label: 'provider mismatch', records: [{...group, prefix: 'different'}], count: 1},
      {label: 'wrong role', rawRole: 'user', count: 1},
      {label: 'reasoning projection', rawRole: 'assistant', displayRole: 'thinking', count: 1},
      {label: 'explicit unrelated anchor', records: [{...group, matched_text: 'something else', start_idx: 0, end_idx: 14}], count: 1},
      {label: 'unsupported widget layout', view: {layout: 'table'}, count: 1},
      {label: 'competing native marker', body: wrapped(fence() + '\n\n' + marker), count: 1},
    ];
    for (const {label, count, ...options} of examples) {
      const body = draw(options);
      const kept = [...body.querySelectorAll('pre code')].filter(n => !n.closest('.rich-archive-source'));
      check(kept.length === count, label + ': expected literal code to survive');
      if (options.body?.includes('Following chapter') || !options.body) {
        check(body.querySelector('h2')?.textContent === 'Following chapter', label + ': lost neighboring content');
      }
      check(body.querySelectorAll(stripSelector).length <= (options.records?.length ?? 1), label + ': duplicated metadata group');
    }
    const authored = '{  "value": 9007199254740993,\n   "value": "deliberate duplicate key"  }';
    const authoredCode = draw({body: wrapped(fence(authored))}).querySelector('pre code');
    check(authoredCode?.dataset.originalCode === authored, 'Ordinary code copy lost original whitespace or numeric precision');

    const wrappedProgram = payload + '\n\n';
    const wrapper = draw({body: wrapped('<CodeBlock language="json">' + wrappedProgram + '</CodeBlock>')});
    check(wrapper.querySelector('pre code')?.dataset.originalCode === wrappedProgram,
      'Saved code wrapper lost its exact trailing newlines');
    check(!wrapper.querySelector('[data-fence-language="json"]'),
      'Saved code wrapper acquired an authored Markdown fence marker');
    check(wrapper.querySelector('h2')?.previousElementSibling?.querySelector('pre code') ||
      wrapper.querySelector('h2')?.previousElementSibling?.matches('pre,.code-block-container'),
      'A saved code wrapper was displaced by an image request');

    const empty = draw({records: [{...group, images: []}]});
    const source = empty.querySelector('.rich-archive-source pre');
    check(source?.textContent === payload, 'Missing group is not inspectable');
    check(source.closest('aside,figure')?.nextElementSibling?.textContent === 'Following chapter', 'Missing group lost its location');

    let calls = 0;
    const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    renderer.setImageResolver(async url => {
      check(url === 'https://media.example/0.png', 'Incorrect requested image');
      return ++calls === 1 ? null : gif;
    }, {contextToken: 'synthetic'});
    const slot = draw().querySelector('.rich-saved-image-frame [data-image-state]');
    check(calls === 0 && slot.dataset.imageState === 'deferred', 'Click policy made a premature request');
    slot.querySelector('.reader-image-load').click();
    await waitFor(() => slot.dataset.imageState === 'failed', 'Failure was not indicated');
    const retry = slot.querySelector('.reader-image-retry');
    check(retry && !retry.hidden, 'Resolvable failed card has no retry action');
    retry.click();
    await waitFor(() => slot.dataset.imageState === 'loaded', 'Retry did not decode the controlled image');
    check(calls === 2 && host.querySelectorAll(stripSelector).length === 1, 'Retry duplicated request or group');
    return {renders, negativeCases: examples.length, retryCalls: calls};
  } finally {
    renderer.destroy();
    host.remove();
  }
}

// Some converted ChatGPT replies retain an image request as fenced JSON.
// Only an unambiguous provider record from the same assistant message can
// promote that otherwise ordinary example to a carousel.
export function soleGeneratedImageGroup(message, records, own) {
  if (own(own(message, 'author'), 'role') !== 'assistant') return undefined;
  let group;
  for (let index = 0; index < records.length; index++) {
    const item = Object.getOwnPropertyDescriptor(records, String(index));
    if (!item || !Object.hasOwn(item, 'value')) return undefined;
    if (own(item.value, 'type') !== 'image_group') continue;
    if (group) return undefined;
    group = item.value;
  }
  if (own(group, 'prefix') !== 'genui') return undefined;
  // A record carrying its own anchor is not the unanchored export variant.
  for (const key of ['start_idx', 'end_idx', 'matched_text']) {
    if (own(group, key) != null) return undefined;
  }
  return group;
}

// Only native image markers provide an explicit placement target. Offsets that
// describe text in a different representation never consume ordinary Markdown.
export function imageAnchor(record, own) {
  const start = own(record, 'start_idx'), end = own(record, 'end_idx');
  const text = own(record, 'matched_text');
  if (text != null && (typeof text !== 'string' || !text || text.length > 32768)) return;
  if (start == null && end == null) return text ? Object.freeze({text}) : undefined;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
      start >= 0 && end > start && end - start <= 32768) return Object.freeze({start, end, text});
}

export function anchoredImageRequests(root, groups, sourceText) {
  const placements = new Map(), claimed = new Set();
  const markers = new Map();
  for (const node of root.querySelectorAll('.rich-archived-widget[data-archive-family]')) {
    if (!['i', 'image_group', 'image', 'images', 'async_image_group'].includes(node.dataset.archiveFamily)) continue;
    const source = node.querySelector('.rich-archive-source pre')?.textContent;
    if (!source || node.dataset.archiveFamily === 'async_image_group' && !isNativeCarouselRequest(source)) continue;
    markers.set(source, markers.has(source) || node.parentNode !== root ? null : node);
  }
  for (const group of groups) {
    const anchor = group.anchor;
    if (!anchor || (anchor.end !== undefined && anchor.end > sourceText.length)) continue;
    const source = anchor.start === undefined ? anchor.text : sourceText.slice(anchor.start, anchor.end);
    if (!source || anchor.text != null && anchor.text !== source) continue;
    const node = markers.get(source);
    if (!node) continue;
    const position = sourceText.indexOf(source);
    if (position < 0 || position !== sourceText.lastIndexOf(source)) continue;
    if (claimed.has(node)) {
      // Conflicting records cannot both be the target of the same marker.
      placements.delete(node);
      continue;
    }
    claimed.add(node);
    placements.set(node, group);
  }
  return new Map([...placements].map(([node, group]) => [group, {node, source: node.querySelector('.rich-archive-source pre').textContent}]));
}

function isCarouselRequest(text) {
  if (!text || text.length > 32_768 || !text.includes('"async_image_group"')) return false;
  let data;
  try { data = JSON.parse(text); } catch { return false; }
  if (data === null || typeof data !== 'object' || Object.keys(data).length !== 1) return false;
  const request = data.async_image_group;
  if (!request || request.layout !== 'carousel' || !Array.isArray(request.query)) return false;
  if (request.query.length < 1 || request.query.length > 32 ||
      !request.query.every(query => typeof query === 'string' && query.length <= 4096 && query.trim())) return false;
  if (Object.hasOwn(request, 'numPerQuery') && (!Number.isSafeInteger(request.numPerQuery) ||
      request.numPerQuery < 1 || request.numPerQuery > 64)) return false;
  return Object.keys(request).every(key => ['query', 'layout', 'numPerQuery'].includes(key));
}

function isNativeCarouselRequest(source) {
  return Boolean(source?.startsWith('genui') && source.endsWith('') &&
    isCarouselRequest(source.slice('genui'.length, -1)));
}

export function findImageRequest(root) {
  // A second image marker, even inside an unsupported/nested layout, leaves
  // the intended destination ambiguous. Keep the independently saved strip.
  if (root.querySelector('.rich-image-group-unavailable, [data-archive-family="image_group"], ' +
      '[data-archive-family="i"], [data-archive-family="images"], [data-archive-family="image"]')) return null;
  let request;
  for (const node of root.querySelectorAll('pre[data-fence-language="json" i], [data-archive-family="async_image_group"]')) {
    const native = node.dataset.archiveFamily === 'async_image_group';
    const source = native ? node.querySelector('.rich-archive-source pre')?.textContent :
      node.firstElementChild?.dataset.originalCode ?? node.firstElementChild?.textContent;
    if (native) {
      // Only the supported GenUI protocol may supply this marker. A future
      // widget with a similar family stays inspectable until its schema is known.
      if (!isNativeCarouselRequest(source)) return null;
    } else if (!isCarouselRequest(source)) continue;
    if (request || node.parentNode !== root) return null;
    request = {node, source: source || ''};
  }
  return request;
}

// Replacement characters have already lost the original bytes. Prefer an
// intact label stored on this item, then its verified source hostname.
export function savedImageTitle(labels, source) {
  for (const label of labels) {
    if (typeof label === 'string' && label.length <= 2048 && label.trim() &&
        !label.includes('\uFFFD')) return label;
  }
  return source ? new URL(source).hostname : '';
}

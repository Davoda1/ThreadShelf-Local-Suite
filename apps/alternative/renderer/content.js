/* ThreadShelf Local Alternative — isolated archive rendering. */
(function () {
  'use strict';
  const rich = window.TSARich;
  const sources = new Map();
  let sequence = 0;
  let diagramSequence = 0;
  let diagramQueue = Promise.resolve();
  const labels = {user: 'You', assistant: 'Assistant', reasoning: 'Reasoning', system: 'System', tool: 'Tool'};
  const escape = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  function safeUrl(value, image = false) {
    const text = String(value || '').trim();
    if (text.length > 8192 || /[\u0000-\u0020\u007f\\]/.test(text)) return null;
    try {
      const url = new URL(text);
      if (url.username || url.password) return null;
      if (['http:', 'https:'].includes(url.protocol) || (!image && url.protocol === 'mailto:')) return url.href;
    } catch { /* An archive-local/sandbox URL cannot be resolved by this app. */ }
    return null;
  }
  // Only explicit raster data and HTTP(S) image sources can be mounted. Sources
  // stay inert until bind applies the current image-loading preference.
  const RASTER_DATA = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/i;
  function safeImageSource(value) {
    if (typeof value !== 'string' || !value || value.length > 8 * 1024 * 1024) return null;
    if (RASTER_DATA.test(value)) {
      const payload = value.slice(value.indexOf(',') + 1);
      return payload.length % 4 === 0 ? value : null;
    }
    return safeUrl(value, true);
  }
  function imageSlot(value, label, saved) {
    const url = safeImageSource(value);
    const host = url && !/^data:/i.test(url) ? new URL(url).hostname : 'embedded image';
    const dimensions = saved ? ` data-saved-raster-width="${saved.width}" data-saved-raster-height="${saved.height}"` : '';
    return `<span class="tsa-image-slot" role="group" aria-label="${escape(label)}" data-image-state="${url ? 'deferred' : 'missing'}"${dimensions}><span class="tsa-image-icon" aria-hidden="true">▧</span><span class="tsa-image-label">${escape(label)}</span>${url ? `<button type="button" data-load-image="${escape(url)}" data-image-alt="${escape(label)}" aria-label="Load image · ${escape(label)}" title="Load this image here from ${escape(host)}">Load image · ${escape(host)}</button>` : '<span class="tsa-image-note">Image not available in this export</span>'}</span>`;
  }
  function savedAssetHtml(saved, message) {
    if (!saved.images.length && !saved.unavailable && !message.unavailableAssets) return '';
    return `<div class="tsa-saved-assets" role="group" aria-label="Saved images"><p class="tsa-saved-assets-label">${saved.images.length ? 'Images retained with this message' : 'Saved image attachment'}</p>${saved.images.map(asset => `<figure class="tsa-saved-asset">${imageSlot(asset.url, asset.label || 'Saved image', asset)}${asset.label ? `<figcaption>${escape(asset.label)}</figcaption>` : ''}</figure>`).join('')}${saved.unavailable || message.unavailableAssets ? imageSlot('', 'Saved image unavailable') : ''}</div>`;
  }
  function messageBody(message, query) {
    let html = markdown(message.displayContent ?? message.content, message.richContext, message.role);
    const saved = rich?.Assets?.normalizeSavedRasterAssets(message.assets) || {images: [], unavailable: false};
    const hasBindings = saved.images.some(asset => asset.query || asset.refs?.length);
    const context = message.richContext;
    if (!hasBindings && !context?.imageGroups?.length && !context?.sourceList?.length) {
      return highlight(html, query) + savedAssetHtml(saved, message);
    }
    const template = document.createElement('template');
    template.innerHTML = html;
    const makeSlot = (url, label, dimensions) => {
      const slot = document.createElement('template');
      slot.innerHTML = imageSlot(url, label || 'Saved image', dimensions);
      return slot.content.firstElementChild;
    };
    if (hasBindings) {
      const placed = rich.Renderer.placeBoundRichImages(template.content, saved.images,
        asset => makeSlot(asset.url, asset.label, asset));
      saved.images = saved.images.filter(asset => !placed.has(asset));
    }
    template.innerHTML = highlight(template.innerHTML, query) + savedAssetHtml(saved, message);
    // Source pages stay ordinary links. Only the explicit image/thumbnail URL
    // enters Alternative's own click-to-load/automatic image controller.
    rich.Renderer.appendSavedMessageReferences(template.content, context,
      asset => makeSlot(asset.contentUrl || asset.thumbnailUrl, asset.title), undefined,
      {assistant: message.role === 'assistant', sourceText: message.content});
    return template.innerHTML;
  }
  // A linked image is never an external-browser action. Split only the image
  // out of its link and retain neighboring linked text and inline formatting.
  function unlinkImages(container) {
    const split = node => {
      if (node.nodeType === 1 && node.classList.contains('tsa-image-slot')) return [{node, image:true}];
      if (node.nodeType !== 1 || !node.querySelector('.tsa-image-slot')) return [{node:node.cloneNode(true), image:false}];
      return [...node.childNodes].flatMap(split).map(part => {
        if (part.image) return part;
        const parent = node.cloneNode(false); parent.append(part.node);
        return {node:parent,image:false};
      });
    };
    for (const anchor of [...container.querySelectorAll('a')]) {
      if (!anchor.querySelector('.tsa-image-slot')) continue;
      const fragment = anchor.ownerDocument.createDocumentFragment(); let textLink = null;
      for (const part of [...anchor.childNodes].flatMap(split)) {
        if (part.image) { fragment.append(part.node); textLink = null; }
        else {
          if (!textLink) { textLink=anchor.cloneNode(false); fragment.append(textLink); }
          textLink.append(part.node);
        }
      }
      anchor.replaceWith(fragment);
    }
  }
  function textValue(value) {
    if (value == null) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (Array.isArray(value)) return value.map(textValue).filter(Boolean).join('\n\n');
    if (typeof value === 'object') {
      if (value.text !== undefined) return textValue(value.text);
      if (value.parts !== undefined) return textValue(value.parts);
      if (value.content !== undefined) return textValue(value.content);
      if (value.type === 'image' || value.content_type === 'image_asset_pointer' || value.image_url || value.asset_pointer) return '[Image attachment — not included in the readable export]';
      if (/audio|video/.test(value.type || value.content_type || '')) return '[Media attachment — not included in the readable export]';
      try { return JSON.stringify(value, null, 2); } catch { return '[Unavailable content]'; }
    }
    return '';
  }
  function rawMessages(thread) {
    const raw = thread.raw || thread;
    const mapping = raw.mapping;
    if (!mapping || typeof mapping !== 'object') return [];
    const branch = [];
    let current = raw.current_node;
    const seen = new Set();
    while (current && mapping[current] && !seen.has(current) && seen.size < 20000) {
      seen.add(current); const node = mapping[current];
      if (node.message) branch.push({...node.message, source_message_id:node.message.id, source_node_id:current});
      current = node.parent;
    }
    if (branch.length) return branch.reverse();
    return Object.entries(mapping).filter(([,node]) => node?.message).map(([id,node]) => ({...node.message, source_message_id:node.message.id, source_node_id:id})).sort((a, b) => (a.create_time || 0) - (b.create_time || 0));
  }
  // The display projection is limited to typed assistant data. Keep ordinary
  // JSON examples literal, including examples with the same envelope keys.
  function createThoughtReader(thread) {
    const raw = thread.raw || thread;
    const mapping = raw.mapping || raw.thread?.raw?.mapping;
    let byId;
    function original(entry, item) {
      if (entry.content === item && typeof item === 'object') return entry;
      const id = entry.source_message_id;
      if (typeof id !== 'string' || !id || !mapping) return null;
      if (typeof entry.source_node_id === 'string') {
        const message = Object.hasOwn(mapping, entry.source_node_id) && mapping[entry.source_node_id]?.message;
        return message?.id === id ? message : null;
      }
      if (!byId) {
        byId = new Map();
        const keys = Object.keys(mapping);
        if (keys.length <= 20_000) for (const key of keys) {
          const message = mapping[key]?.message;
          if (typeof message?.id === 'string') byId.set(message.id, byId.has(message.id) ? null : message);
        }
      }
      return byId.get(id);
    }
    return (entry, item, text, role) => {
      if (!['assistant','reasoning'].includes(role) || text.length > 1024 * 1024) return null;
      const message = original(entry, item);
      if (!message || (message.author?.role || entry.source_role || entry.role) !== 'assistant') return null;
      const body = message.content;
      if (!body || typeof body !== 'object') return null;
      let display;
      if (body.content_type === 'reasoning_recap' && typeof body.content === 'string'
          && Object.keys(body).every(key => key === 'content_type' || key === 'content')) {
        display = body.content;
      } else if (body.content_type === 'thoughts' && Array.isArray(body.thoughts) && body.thoughts.length <= 1024
          && Object.keys(body).every(key => ['content_type','source_analysis_msg_id','thoughts'].includes(key))) {
        const sections = [];
        for (const thought of body.thoughts) {
          if (!thought || typeof thought !== 'object' || Array.isArray(thought)
              || !Object.keys(thought).every(key => ['chunks','content','finished','summary'].includes(key))
              || (thought.content != null && typeof thought.content !== 'string')
              || (thought.summary != null && typeof thought.summary !== 'string')
              || (thought.finished != null && typeof thought.finished !== 'boolean')) return null;
          const chunks = thought.chunks ?? [];
          if (!Array.isArray(chunks) || chunks.length > 8192 || chunks.some(chunk => typeof chunk !== 'string')) return null;
          const joined = chunks.join('');
          if (thought.content && joined && joined !== thought.content) return null;
          const passage = thought.content || joined;
          if (passage.trim()) sections.push(passage);
        }
        display = sections.join('\n\n');
      }
      if (!display?.trim()) return null;
      if (body === item || text === display) return display;
      // A converted turn may contain a serialization of this exact native record.
      // A transformed turn that disagrees with its native message stays literal.
      try { return JSON.stringify(JSON.parse(text)) === JSON.stringify(body) ? display : null; }
      catch { return null; }
    };
  }
  function normalize(thread = {}) {
    const readThought = createThoughtReader(thread);
    let entries = Array.isArray(thread) ? thread : thread.turns || thread.messages;
    const raw = thread.raw || thread;
    const sequenceKnown = Array.isArray(entries) || !!(raw.current_node && raw.mapping?.[raw.current_node]);
    if (!Array.isArray(entries)) entries = rawMessages(thread);
    const source = thread.raw ? thread : {...thread, raw:thread};
    const resolveContext = rich?.Context?.createRichContextResolver(source) || (() => ({}));
    let findOriginal;
    const result = [];
    for (let index = 0; index < entries.length; index++) {
      const entry = typeof entries[index] === 'object' && entries[index] !== null ? entries[index] : {content: entries[index]};
      const fields = ['user', 'thinking', 'ai'].filter(key => entry[key] !== undefined && entry[key] !== null);
      const items = fields.length ? fields.map(key => ({role: key === 'user' ? 'user' : key === 'thinking' ? 'reasoning' : ['tool','system'].includes(entry.source_role) ? entry.source_role : 'assistant', content: entry[key]})) : [{role: entry.role || entry.author?.role || entry.source_role || 'assistant', content: entry.content ?? entry.text ?? ''}];
      const context = resolveContext(entry);
      const compound = items.length > 1 && typeof entry.source_message_id === 'string';
      let ownerRole;
      if (compound && rich?.Context?.createSavedMessageLookup) {
        findOriginal ??= rich.Context.createSavedMessageLookup(source);
        const original = findOriginal(entry);
        ownerRole = original?.author?.role;
        if (ownerRole === 'assistant' && (original.channel === 'analysis' ||
            ['thoughts','reasoning_recap'].includes(original.content?.content_type))) ownerRole = 'reasoning';
      }
      for (const [itemIndex, item] of items.entries()) {
        let role = String(item.role).toLowerCase();
        if (['thinking', 'analysis', 'reasoning'].includes(role) || (role === 'assistant' && (entry.channel || entry.metadata?.channel) === 'analysis')) role = 'reasoning';
        if (!Object.hasOwn(labels, role)) role = 'assistant';
        const content = textValue(item.content);
        const displayContent = readThought(entry, item.content, content, role);
        const assets = itemIndex === items.length - 1 && Array.isArray(entry.assets) ? entry.assets : [];
        if (!content.trim() && !entry.model && !assets.length) continue;
        const createdAt = entry.createdAt ?? entry.created_at ?? entry.create_time ?? '';
        const turnIndex = Number.isSafeInteger(Number(entry.turnIndex ?? entry.turn_index)) ? Number(entry.turnIndex ?? entry.turn_index) : index;
        result.push({id: `message-${result.length}`, role:displayContent == null ? role : 'reasoning', content, ...(displayContent == null ? {} : {displayContent, sourceRole:role}), originalJsonOnly:sequenceKnown && window.TSAVisibility?.originalJsonOnly(entry, content) === true, ...(assets.length ? {assets} : {}), model: String(entry.model || entry.metadata?.model_slug || ''), createdAt, turnIndex, sourceTurnPosition:index, richContext: !compound || role === ownerRole ? context : {}});
      }
    }
    return result;
  }
  function codeLanguage(value) {
    return String(value || 'text').trim().split(/\s/)[0].slice(0, 40).replace(/[^a-zA-Z0-9_+#.\/-]/g, '') || 'text';
  }
  const renderer = window.marked ? new window.marked.Renderer() : null;
  // Keep file-citation tokens local to this renderer. Source messages, copying,
  // exports and the shared rich/math renderer retain their original inputs.
  const markdownParser = window.marked ? new window.marked.Marked({
    extensions: window.TSAFileCitations
      ? [window.TSAFileCitations.createFileCitationExtension({style:'chip',classPrefix:'tsa-file'})]
      : []
  }) : null;
  if (markdownParser && window.TSAVeniceCitations) markdownParser.use(window.TSAVeniceCitations.createVeniceCitationExtension());
  if (renderer) {
    renderer.html = token => window.TSASafeHtml?.renderSafeHtml(token.raw || token.text || token) ?? escape(token.raw || token.text || token);
    renderer.code = token => {
      const rawFence = String(token.lang || '');
      const source = rich?.ExportBlocks?.markdownCodeText(token) ?? String(token.text || '');
      // Preserve fence eligibility before the highlighter infers/normalizes a
      // language. Explicit text/html fences must never gain an SVG preview.
      const svgFence = /^(?:svg|xml)?$/i.test(rawFence.trim());
      const htmlFence = /^(?:unknown|html|htm|html5)?$/i.test(rawFence.trim());
      const parsed = window.TSAHighlight?.render(source, rawFence);
      const language = parsed?.language || codeLanguage(rawFence).toLowerCase();
      const label = parsed?.label || language;
      const reason = parsed?.reason || 'plain';
      const explicitJson = rawFence.trim().toLowerCase() === 'json' &&
        typeof token.raw === 'string' && /^ {0,3}(?:`{3,}|~{3,})/.test(token.raw);
      const html = parsed?.html ?? escape(source);
      return `<div class="tsa-code-block" data-code-language="${escape(language)}"${explicitJson ? ' data-saved-request-fence=""' : ''} data-highlight="${escape(reason)}"${svgFence ? ` data-svg-fence="${escape(rawFence.trim())}"` : ''}${htmlFence ? ` data-html-fence="${escape(rawFence.trim())}"` : ''}><div class="tsa-code-toolbar"><span${rawFence ? ` title="Original fence: ${escape(rawFence)}"` : ''}>${escape(label)}</span><button type="button" data-copy-code aria-label="Copy ${escape(label)} code">Copy code</button></div><pre><code class="hljs language-${escape(language)}">${html}</code></pre></div>\n`;
    };
    renderer.link = function (token) {
      const label = this.parser.parseInline(token.tokens || []);
      const url = safeUrl(token.href);
      return url ? `<a href="${escape(url)}" rel="noopener noreferrer" target="_blank"${token.title ? ` title="${escape(token.title)}"` : ''}>${label}</a>` : `<span class="tsa-unavailable-link" title="This saved link cannot be opened here">${label}</span>`;
    };
    renderer.image = token => {
      const label = token.text || token.title || 'Archived image';
      return imageSlot(token.href, label);
    };
  }
  function sanitize(html) {
    const template = document.createElement('template'); template.innerHTML = html;
    const allowed = new Set(['P','BR','HR','H1','H2','H3','H4','H5','H6','BLOCKQUOTE','UL','OL','LI','STRONG','B','EM','I','DEL','S','CODE','PRE','A','TABLE','THEAD','TBODY','TFOOT','TR','TH','TD','SPAN','DIV','SUP','SUB','KBD','BUTTON','INPUT']);
    for (const tag of window.TSASafeHtml?.SAFE_HTML_TAGS || []) allowed.add(tag.toUpperCase());
    const attributes = new Set(['class','title','href','target','rel','align','start','colspan','rowspan','type','disabled','checked','role','aria-label','data-code-language','data-highlight','data-svg-fence','data-html-fence','data-saved-request-fence','data-copy-code','data-load-image','data-image-alt','data-image-state']);
    for (const element of [...template.content.querySelectorAll('*')]) {
      if (!allowed.has(element.tagName)) { element.replaceWith(document.createTextNode(element.textContent || '')); continue; }
      for (const attr of [...element.attributes]) {
        if (['style','lang','dir','scope','value','datetime','open'].includes(attr.name)) {
          const safe = window.TSASafeHtml?.safeHtmlAttribute(element.tagName,attr.name,attr.value);
          if (safe == null || (attr.name==='style' && !safe)) element.removeAttribute(attr.name);
          else element.setAttribute(attr.name,safe);
          continue;
        }
        const citationAria = element.tagName === 'SPAN' && ['aria-disabled','aria-hidden'].includes(attr.name);
        if ((!attributes.has(attr.name) && !citationAria) || /^on/i.test(attr.name)) element.removeAttribute(attr.name);
      }
      if (element.tagName === 'A') {
        const url = safeUrl(element.getAttribute('href'));
        if (url) { element.setAttribute('href',url); element.setAttribute('rel','noopener noreferrer'); element.setAttribute('target','_blank'); } else element.removeAttribute('href');
      }
      if (element.hasAttribute('data-load-image') && !safeImageSource(element.getAttribute('data-load-image'))) element.removeAttribute('data-load-image');
      if (element.tagName === 'INPUT') { element.type = 'checkbox'; element.disabled = true; }
    }
    template.content.querySelectorAll('table').forEach(table => { const div = document.createElement('div'); div.className='tsa-table-scroll'; div.tabIndex=0; div.setAttribute('role','region'); div.setAttribute('aria-label','Scrollable table'); table.replaceWith(div); div.append(table); });
    unlinkImages(template.content);
    return template.innerHTML;
  }
  function renderCode(text, lang) {
    return renderer ? sanitize(renderer.code({text, lang})) : `<pre><code>${escape(text)}</code></pre>`;
  }
  function basicMarkdown(text) {
    if (!renderer) return `<pre class="tsa-plain-fallback">${escape(text)}</pre>`;
    const protectedMath = rich?.Math?.protectMathInMarkdown(text) || {content: text, ids: []};
    try {
      const html = sanitize(markdownParser.parse(protectedMath.content,{renderer,gfm:true,breaks:true}));
      return rich?.Math ? rich.Math.restoreMathPlaceholders(html,protectedMath.ids) : html;
    } catch {
      rich?.Math?.discardMathRecords(protectedMath.ids);
      return `<pre class="tsa-plain-fallback">${escape(text)}</pre>`;
    }
  }
  function markdown(text, context = {}, role = '') {
    const value = textValue(text);
    const jsonCode = window.TSAJsonResponse?.formatJsonResponse(value, role);
    if (jsonCode != null) {
      // Keep JSON literal: do not interpret embedded rich tags, math or HTML.
      // The sources map still retains the exact archived message for copying.
      return renderer ? sanitize(renderer.code({text:jsonCode, lang:'json'}))
        : `<pre class="tsa-plain-fallback">${escape(jsonCode)}</pre>`;
    }
    if (value.length > 2 * 1024 * 1024) return `<pre class="tsa-plain-fallback">${escape(value)}</pre>`;
    try {
      if (rich) {
        const prepared = rich.Parser.prepareRichMarkdown(value, {preserveRejected: true});
        if (prepared.literalOnly) return `<pre class="tsa-plain-fallback">${escape(value)}</pre>`;
        return rich.Renderer.renderRichHtml(basicMarkdown(prepared.content),prepared.records,{renderMarkdown:basicMarkdown,renderCode,context});
      }
      return basicMarkdown(value);
    } catch { return basicMarkdown(value); }
  }
  /** Mark literal search matches across inline token spans without flattening
   * syntax markup or joining text across separate semantic blocks. Returned
   * groups contain every DOM segment belonging to one logical search hit. */
  function markMatches(root, query, className = 'tsa-query-hit') {
    const needle = String(query || '').trim();
    if (!root || !needle || needle.length > 1000) return [];
    const doc = root.ownerDocument || document;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const groups = [];
    let activeBlock = null, activeGroup = null;
    const blockSelector = 'p,pre,li,h1,h2,h3,h4,h5,h6,td,th,blockquote,summary,.rich-text,.rich-title,.rich-caption';
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent) continue;
      if (node.parentElement?.closest('button,svg,mjx-container,script,style,.chatgpt-math-placeholder')) { activeBlock = null; activeGroup = null; continue; }
      let block = node.parentElement?.closest(blockSelector);
      if (!block || !root.contains(block)) {
        block = node.parentElement;
        // Loose text within inline markup belongs to its nearest non-inline
        // container, so emphasis and links do not split a searchable phrase.
        while (block && block.parentElement && block.parentElement !== root && /^(?:SPAN|A|STRONG|B|EM|I|CODE|DEL|S|SUP|SUB|KBD|MARK)$/.test(block.tagName)) block = block.parentElement;
      }
      block = block || root;
      if (block !== activeBlock || !activeGroup) { activeBlock = block; activeGroup = {text: '', nodes: []}; groups.push(activeGroup); }
      const group = activeGroup;
      group.nodes.push({node, start: group.text.length, end: group.text.length + node.textContent.length});
      group.text += node.textContent;
    }
    const pattern = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const matches = [];
    for (const group of groups) {
      const ranges = [];
      for (const match of group.text.matchAll(pattern)) {
        if (matches.length >= 2000) break;
        const segments = [];
        ranges.push({start: match.index, end: match.index + match[0].length, segments});
        matches.push(segments);
      }
      if (!ranges.length) continue;
      let rangeStart = 0;
      for (const entry of group.nodes) {
        while (rangeStart < ranges.length && ranges[rangeStart].end <= entry.start) rangeStart++;
        if (rangeStart >= ranges.length) break;
        const value = entry.node.textContent;
        const fragment = doc.createDocumentFragment();
        let last = 0, changed = false;
        for (let i = rangeStart; i < ranges.length && ranges[i].start < entry.end; i++) {
          const range = ranges[i];
          const begin = Math.max(0, range.start - entry.start);
          const end = Math.min(value.length, range.end - entry.start);
          if (begin >= end) continue;
          fragment.append(doc.createTextNode(value.slice(last, begin)));
          const mark = doc.createElement('mark'); mark.className = className;
          mark.textContent = value.slice(begin, end); fragment.append(mark);
          range.segments.push(mark); last = end; changed = true;
        }
        if (changed) { fragment.append(doc.createTextNode(value.slice(last))); entry.node.replaceWith(fragment); }
      }
      if (matches.length >= 2000) break;
    }
    return matches.filter(segments => segments.length);
  }
  function highlight(html, query) {
    if (!String(query || '').trim()) return html;
    const template = document.createElement('template'); template.innerHTML = html;
    markMatches(template.content, query);
    return template.innerHTML;
  }
  function words(value) { return (String(value).match(/[\p{L}\p{N}]+(?:['’_-][\p{L}\p{N}]+)*/gu) || []).length; }
  function summary(value, length=90) { const text=value.replace(/[#*_`>]/g,'').replace(/\s+/g,' ').trim(); return text.length>length ? text.slice(0,length-1)+'…' : text; }
  function renderThread(thread,options={}) {
    sources.clear(); rich?.Math?.clearPendingMath();
    const normalized=normalize(thread); const messages=window.TSAVisibility?.visibleMessages(normalized,options.hideIntermediateJson===true) || normalized; const run=++sequence;
    const providerLabel=({chatgpt:'ChatGPT',openai:'ChatGPT',claude:'Claude',anthropic:'Claude'})[String(thread?.provider||'').toLowerCase()]||'Assistant';
    const metricMessages=window.TSAVisibility?.visibleMessages(normalized,false)||normalized;
    const metrics={messages:metricMessages.length,user:0,assistant:0,reasoning:0,tool:0,system:0,words:0,characters:0,readingMinutes:0};
    for(const message of metricMessages){metrics[message.role]++;const shown=message.displayContent ?? message.content;metrics.words+=words(shown);metrics.characters+=shown.length;}
    const outline=[];
    const html=messages.map((message,index)=>{
      if(message.role==='user')outline.push({id:message.id,label:summary(message.content)||`Prompt ${outline.length+1}`,index,role:message.role});
      const key=`${run}-${index}`;sources.set(key,message);
      const createdTime=window.TSAVisibility.timestampMillis(message.createdAt),date=createdTime===null?null:new Date(createdTime); const time=date ? `<time datetime="${escape(date.toISOString())}" title="${escape(date.toLocaleString())}">${escape(date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}))}</time>` : '';
      const label=message.role==='assistant'?providerLabel:labels[message.role];
      const header=`<div class="tsa-message-meta"><span class="tsa-role">${label}</span>${message.model ? `<span class="tsa-model">${escape(message.model)}</span>` : ''}${time}<button type="button" class="tsa-copy-message" data-copy-message aria-label="Copy ${label.toLowerCase()} message">Copy</button></div>`;
      const body=`<div class="message-content">${messageBody(message,options.query)}</div>`;
      const fold=['reasoning','tool','system'].includes(message.role);
      return `<article id="${message.id}" class="tsa-message message tsa-${message.role}" data-role="${message.role}" data-turn-index="${message.turnIndex}" data-message-index="${index}" data-source-key="${key}" tabindex="-1">${header}${fold ? `<details class="tsa-message-details"${message.role==='reasoning'&&options.showReasoning?' open':''}><summary>${message.role==='reasoning'?'Reasoning notes':'Saved '+labels[message.role].toLowerCase()+' message'}<span>${words(message.displayContent ?? message.content).toLocaleString()} words</span></summary>${body}</details>`:body}</article>`;
    }).join('');
    metrics.readingMinutes=metrics.words?Math.max(1,Math.ceil(metrics.words/220)):0;
    return {html:html||'<p class="tsa-empty-thread">This conversation has no readable messages.</p>',outline,metrics,messages};
  }
  function plainText(thread) { return normalize(thread).map(message=>`${labels[message.sourceRole ?? message.role]}${message.model?' · '+message.model:''}\n\n${message.content}`).join('\n\n────────────────────\n\n'); }
  async function clipboard(text, custom) {
    if(custom) return custom(text);
    if(navigator.clipboard?.writeText) {try{return await navigator.clipboard.writeText(text);}catch{}}
    const previous=document.activeElement;const textarea=document.createElement('textarea');textarea.value=text;textarea.style.cssText='position:fixed;left:-10000px;top:0';document.body.append(textarea);textarea.select();const ok=document.execCommand('copy');textarea.remove();previous?.focus?.();if(!ok)throw new Error('Copy unavailable');
  }
  function status(button,text) { const before=button.textContent;button.textContent=text;setTimeout(()=>{if(button.isConnected)button.textContent=before;},1400); }
  // Some Mermaid diagram types emit HTML labels even with htmlLabels disabled.
  // Keep the generated box coordinates and visible text in the SVG namespace.
  function replaceDiagramLabels(root) {
    const boxes = root.querySelectorAll('foreignObject');
    if (!boxes.length) return;
    const svgNamespace = 'http://www.w3.org/2000/svg';
    const context = document.createElement('canvas').getContext('2d');
    for (const box of boxes) {
      const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(key => Number(box.getAttribute(key)));
      if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
        box.remove();
        continue;
      }
      const label = box.cloneNode(true);
      for (const node of label.querySelectorAll('style,template')) node.remove();
      for (const node of label.querySelectorAll('br')) node.replaceWith('\n');
      for (const node of label.querySelectorAll('p,div,li')) node.append('\n');
      const paragraphs = label.textContent.split('\n').map(value => value.trim()).filter(Boolean);
      if (!paragraphs.length) { box.remove(); continue; }
      const weight = label.querySelector('b,strong') ? 'bold' : 'normal';
      const size = 16;
      if (context) context.font = weight + ' ' + size + 'px sans-serif';
      const measure = value => context ? context.measureText(value).width : value.length * size * 0.55;
      const lines = [];
      for (const paragraph of paragraphs) {
        let line = '';
        for (const word of paragraph.split(/\s+/)) {
          const next = line ? line + ' ' + word : word;
          if (line && measure(next) > width) {
            lines.push(line);
            line = word;
          } else line = next;
        }
        lines.push(line);
      }
      const lineHeight = Math.min(size * 1.2, height / lines.length);
      const fontSize = Math.min(size, lineHeight / 1.2);
      const text = document.createElementNS(svgNamespace, 'text');
      text.setAttribute('font-family', 'sans-serif');
      text.setAttribute('font-size', String(fontSize));
      text.setAttribute('font-weight', weight);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'central');
      for (const [index, line] of lines.entries()) {
        const span = document.createElementNS(svgNamespace, 'tspan');
        span.setAttribute('x', String(x + width / 2));
        span.setAttribute('y', String(y + height / 2 + (index - (lines.length - 1) / 2) * lineHeight));
        if (measure(line) * fontSize / size > width) {
          span.setAttribute('textLength', String(width));
          span.setAttribute('lengthAdjust', 'spacingAndGlyphs');
        }
        span.textContent = line;
        text.append(span);
      }
      box.replaceWith(text);
    }
  }

  function sanitizeDiagram(svg) {
    const template=document.createElement('template');template.innerHTML=svg;
    for(const element of template.content.querySelectorAll('script,iframe,object,embed'))element.remove();
    replaceDiagramLabels(template.content);
    for(const style of template.content.querySelectorAll('style')) { if(/@import|@font-face|\\/i.test(style.textContent)) style.remove(); else style.textContent=style.textContent.replace(/url\s*\([^)]*\)/gi,'none'); }
    for(const element of template.content.querySelectorAll('*'))for(const attr of [...element.attributes])if(/^on/i.test(attr.name)||(/^(href|xlink:href)$/i.test(attr.name)&&!attr.value.startsWith('#')))element.removeAttribute(attr.name);
    return template.innerHTML;
  }

  // Keep syntax-highlighted source separate from presentation-only line numbers.
  // Splitting a multiline token clones its element ancestry rather than flattening
  // HTML or re-highlighting lines independently (which loses multiline grammars).

  const MAX_NUMBERED_CODE_LINES = 10_000;

  function exceedsLineLimit(source) {
    let lines = 1;
    let offset = source.indexOf('\n');
    while (offset !== -1) {
      if (++lines > MAX_NUMBERED_CODE_LINES) return true;
      offset = source.indexOf('\n', offset + 1);
    }
    return false;
  }

  function highlightedLines(code) {
    const doc = code.ownerDocument;
    const lines = [doc.createDocumentFragment()];
    const ancestors = [];
    let copies = [];
    const parent = () => copies.at(-1) || lines.at(-1);
    const nextLine = () => {
      lines.push(doc.createDocumentFragment());
      copies = [];
      for (const ancestor of ancestors) {
        const clone = ancestor.cloneNode(false);
        parent().append(clone);
        copies.push(clone);
      }
    };
    const visit = node => {
      if (node.nodeType === 3) {
        const pieces = (node.nodeValue || '').split('\n');
        pieces.forEach((piece, index) => {
          if (index) nextLine();
          if (piece) parent().append(doc.createTextNode(piece));
        });
      } else if (node.nodeType === 1) {
        const clone = node.cloneNode(false);
        parent().append(clone);
        ancestors.push(node);
        copies.push(clone);
        for (const child of node.childNodes) visit(child);
        ancestors.pop();
        copies.pop();
      }
    };
    for (const child of code.childNodes) visit(child);
    return lines;
  }

  function applyCodeBlockPresentation(pre, { codeWrap = false, codeLineNumbers = false } = {}) {
    pre.classList.toggle('code-wrap', codeWrap === true);
    const code = pre.querySelector('code');
    if (code && code.dataset.originalCode === undefined) code.dataset.originalCode = code.textContent || '';
    if (!code || codeLineNumbers !== true || pre.classList.contains('code-line-numbers') || pre.dataset.lineNumbersLimited === 'true') return;
    // Do not turn a generated file with hundreds of thousands of lines into
    // hundreds of thousands of extra DOM elements. Source remains complete.
    if (exceedsLineLimit(code.dataset.originalCode ?? code.textContent ?? '')) {
      const note = code.ownerDocument.createElement('span');
      note.className = 'code-block-note';
      note.textContent = 'Line numbers unavailable for this large block';
      pre.prepend(note);
      pre.dataset.lineNumbersLimited = 'true';
      return;
    }
    const lines = highlightedLines(code);
    const fragment = code.ownerDocument.createDocumentFragment();
    lines.forEach((content, index) => {
      const line = code.ownerDocument.createElement('span');
      line.className = 'code-line';
      const number = code.ownerDocument.createElement('span');
      number.className = 'code-line-number';
      number.setAttribute('aria-hidden', 'true');
      number.setAttribute('role', 'presentation');
      // The numeral is CSS generated content on an empty, unselectable element.
      // It cannot enter textContent, clipboard source, or conversation exports.
      number.dataset.lineNumber = String(index + 1);
      const source = code.ownerDocument.createElement('span');
      source.className = 'code-line-source';
      source.append(content);
      // A visually empty block is omitted by native browser text selection. An
      // explicit break retains an internal empty source line without adding text
      // (or a placeholder character) to the canonical code. The final empty row
      // already represents the preceding newline and must not add a second one.
      if (!source.textContent && index < lines.length - 1) {
        source.append(code.ownerDocument.createElement('br'));
      }
      line.append(number, source);
      fragment.append(line);
      if (index < lines.length - 1) fragment.append(code.ownerDocument.createTextNode('\n'));
    });
    code.replaceChildren(fragment);
    pre.classList.add('code-line-numbers');
    pre.style.setProperty('--code-line-digits', String(String(lines.length).length));
  }

  const codePresentationOptions = new WeakMap();
  const mermaidStates = new WeakMap();
  function diagramTheme() {
    const theme = document.documentElement.dataset.theme;
    return theme === 'dark' || (theme !== 'light' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }
  function configureDiagrams() {
    if (!window.mermaid?.render) return false;
    const theme = diagramTheme() === 'dark' ? 'dark' : 'default';
    const classic = {theme, look:'classic'};
    // Keep Mermaid 12 on the suite's classic diagram appearance and Dagre layout.
    window.mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme,look:'classic',layout:'dagre',suppressErrorRendering:true,htmlLabels:false,flowchart:{...classic,htmlLabels:false,wrappingWidth:200,minNodeWidth:0},sequence:classic,class:classic,state:{...classic,layout:'dagre',wrappingWidth:200,minNodeWidth:0},er:classic,requirement:classic,swimlane:classic,venn:classic,maxTextSize:50000,maxEdges:500,secure:['secure','securityLevel','startOnLoad','maxTextSize','maxEdges','htmlLabels','theme','themeCSS','themeVariables','fontFamily','fontSize']});
    return true;
  }
  function safeDiagramSource(source) {
    // Archive-provided configuration cannot override the reader's security,
    // fonts, theme or renderer. The unmodified source remains separately kept.
    return source.replace(/^\uFEFF/, '').replace(/%%\{[\s\S]*?\}%%/g, '').replace(/^---\s*\n[\s\S]*?\n---\s*\n/, '');
  }
  function diagramState(block) {
    if (mermaidStates.has(block)) return mermaidStates.get(block);
    const code = block.querySelector('pre code'), pre = code?.closest('pre');
    if (!code || !pre) return null;
    const state = {original:code.dataset.originalCode ?? code.textContent ?? '', repaired:'', mode:'original', originalError:'', theme:'', attempts:0, initialized:false};
    const view = document.createElement('div'); view.className = 'tsa-mermaid'; view.hidden = true;
    view.setAttribute('role','img'); view.setAttribute('aria-label','Mermaid diagram');
    const note = document.createElement('p'); note.className = 'tsa-diagram-note'; note.hidden = true;
    const originalDetails = document.createElement('details'); originalDetails.className = 'tsa-diagram-source';
    const summary = document.createElement('summary'); summary.textContent = 'Original diagram source'; originalDetails.append(summary,pre);
    const repairDetails = document.createElement('details'); repairDetails.className = 'tsa-repaired-source'; repairDetails.hidden = true;
    const repairSummary = document.createElement('summary'); repairSummary.textContent = 'Repaired diagram source';
    const repairPre = document.createElement('pre'), repairCode = document.createElement('code'); repairCode.className = 'hljs language-mermaid';
    repairPre.append(repairCode); repairDetails.append(repairSummary,repairPre);
    const toolbar = block.querySelector('.tsa-code-toolbar');
    const badge = document.createElement('span'); badge.className = 'tsa-diagram-badge'; badge.textContent = 'Repaired preview'; badge.hidden = true;
    const toggle = document.createElement('button'); toggle.type = 'button'; toggle.dataset.mermaidToggle = '1'; toggle.hidden = true;
    const copyRepair = document.createElement('button'); copyRepair.type = 'button'; copyRepair.dataset.copyRepaired = '1'; copyRepair.textContent = 'Copy repaired'; copyRepair.hidden = true; copyRepair.setAttribute('aria-label','Copy repaired Mermaid source');
    toolbar?.append(badge,toggle,copyRepair);
    block.append(note,view,originalDetails,repairDetails);
    Object.assign(state,{view,note,originalDetails,repairDetails,repairCode,badge,toggle,copyRepair});
    mermaidStates.set(block,state); block.dataset.mermaidState = 'pending';
    return state;
  }
  function updateDiagramControls(block,state) {
    const repaired = !!state.repaired;
    state.toggle.hidden = state.copyRepair.hidden = state.repairDetails.hidden = !repaired;
    state.badge.hidden = !repaired || state.mode !== 'repaired';
    state.toggle.textContent = state.mode === 'repaired' ? 'Show original' : 'Show repaired';
    state.toggle.setAttribute('aria-pressed',String(state.mode === 'repaired'));
    state.toggle.setAttribute('aria-label',state.mode === 'repaired' ? 'Show original Mermaid source and render error' : 'Show repaired Mermaid preview');
    if (repaired) {
      const repairPre = state.repairCode.parentElement;
      if (state.repairCode.dataset.originalCode !== state.repaired) {
        state.repairCode.textContent = state.repaired;
        state.repairCode.dataset.originalCode = state.repaired;
        repairPre.classList.remove('code-line-numbers');
        delete repairPre.dataset.lineNumbersLimited;
        repairPre.querySelector('.code-block-note')?.remove();
        applyCodeBlockPresentation(repairPre,codePresentationOptions.get(block));
      }
      const copy = block.querySelector('[data-copy-code]');
      if (copy) { copy.textContent = 'Copy original'; copy.setAttribute('aria-label','Copy original Mermaid source'); }
    }
  }
  function diagramFailure(block,state,message,kind='error') {
    state.view.hidden = true; state.note.hidden = false;
    state.note.textContent = message;
    state.originalDetails.open = true;
    block.dataset.mermaidState = kind;
    updateDiagramControls(block,state);
  }
  async function renderDiagramSvg(source) {
    const result = await window.mermaid.render(`tsa-diagram-${++diagramSequence}`,safeDiagramSource(source));
    return sanitizeDiagram(result.svg);
  }
  function displayDiagram(block,state,svg) {
    state.view.innerHTML = svg; state.view.hidden = false; state.note.hidden = true;
    state.theme = diagramTheme(); block.dataset.mermaidTheme = state.theme;
    block.dataset.mermaidState = state.mode === 'repaired' ? 'repaired' : 'rendered';
    updateDiagramControls(block,state);
  }
  async function renderDiagram(block,state,alive) {
    if (!alive() || !block.isConnected) return;
    if (!state.original.trim()) { diagramFailure(block,state,'This diagram has no source.'); return; }
    if (state.original.length > 50000) { diagramFailure(block,state,'Diagram source preserved. This diagram exceeds the preview size limit.','limited'); return; }
    if (state.initialized && state.originalError && state.mode === 'original') {
      diagramFailure(block,state,state.repaired ? 'The original source did not render. Select Show repaired to view the corrected preview.' : 'Diagram source preserved; no supported automatic repair could render this diagram.',state.repaired?'original-error':'error');
      return;
    }
    if (state.repaired && state.mode === 'repaired') {
      try { const svg = await renderDiagramSvg(state.repaired); if (alive() && block.isConnected) displayDiagram(block,state,svg); }
      catch { if (alive()) diagramFailure(block,state,'The repaired diagram could not be displayed. Both source versions remain available.'); }
      return;
    }
    try {
      state.attempts++;
      const svg = await renderDiagramSvg(state.original);
      if (!alive() || !block.isConnected) return;
      state.initialized = true; state.mode = 'original'; displayDiagram(block,state,svg);
    } catch (error) {
      if (!alive() || !block.isConnected) return;
      state.originalError = String(error?.message || error || 'Diagram parse error').replace(/\s+/g,' ').slice(0,600);
      const candidates = (rich?.Repair?.buildMermaidRepairCandidates(safeDiagramSource(state.original)) || []).slice(0,4);
      for (const candidate of candidates) {
        if (candidate.length > 50000) continue;
        try {
          state.attempts++;
          const svg = await renderDiagramSvg(candidate);
          if (!alive() || !block.isConnected) return;
          state.initialized = true; state.repaired = candidate; state.mode = 'repaired';
          displayDiagram(block,state,svg); return;
        } catch { if (!alive() || !block.isConnected) return; }
      }
      state.initialized = true;
      diagramFailure(block,state,'Diagram source preserved; no supported automatic repair could render this diagram.');
    }
  }
  async function diagrams(container,alive) {
    const blocks = [...container.querySelectorAll('.tsa-code-block[data-code-language="mermaid"]')];
    if (!blocks.length) return;
    const available = configureDiagrams();
    for (const block of blocks) {
      if (!alive()) return;
      const state = diagramState(block); if (!state) continue;
      if (!available) { diagramFailure(block,state,'Diagram source preserved. The bundled diagram renderer is unavailable.'); continue; }
      await renderDiagram(block,state,alive);
    }
  }
  const imageControllers = new WeakMap();
  function failedImageArt(document, compact) {
    // Reader's failure designs: corner aperture for inline slots; centered
    // broken-connection artwork for full-width slots. App-owned SVG only.
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox',compact?'0 0 80 68':'204 34 224 50');
    svg.setAttribute('preserveAspectRatio','xMidYMid meet');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
    svg.classList.add('tsa-image-failure-art');
    const parts=compact ? [
      ['path',{class:'tsa-image-accent',d:'M23 7H10v13M57 7h13v13M10 48v13h13M70 48v13H57'}],
      ['path',{d:'m21 47 12-15 10 12 6-7 10 10M27 18h.01'}],
      ['path',{class:'tsa-image-cut-under',d:'m20 55 41-42'}],
      ['path',{class:'tsa-image-accent',d:'m20 55 41-42'}],
    ] : [
      ['rect',{x:208,y:38,width:51,height:42,rx:6}],
      ['circle',{cx:223,cy:50,r:3}],
      ['path',{d:'m1 34 14-12 11 10 10-13 14 18',transform:'translate(208 38)'}],
      ['path',{class:'tsa-image-connection',d:'M269 59h29m46 0h29'}],
      ['path',{class:'tsa-image-accent',d:'m8 4-6 6a8 8 0 0 0 11 11l3-3M18 22l6-6A8 8 0 0 0 13 5l-2 2',transform:'translate(309 45)'}],
      ['path',{class:'tsa-image-cut-under',d:'m0 27 25-28',transform:'translate(309 45)'}],
      ['path',{class:'tsa-image-accent',d:'m0 4-4-4m29 25 4 4',transform:'translate(309 45)'}],
      ['rect',{x:382,y:42,width:42,height:34,rx:5}],
      ['circle',{class:'tsa-image-accent-dot',cx:403,cy:59,r:3}],
    ];
    for(const [tag,attributes] of parts){const part=document.createElementNS(svg.namespaceURI,tag);for(const [name,value] of Object.entries(attributes))part.setAttribute(name,String(value));svg.append(part);}
    return svg;
  }
  function mountImage(wrapper) {
    const button=wrapper.querySelector('[data-load-image]');
    const source=safeImageSource(button?.dataset.loadImage);
    if(!source)return null;
    const doc=wrapper.ownerDocument,alt=button.dataset.imageAlt||'';
    const paragraph=wrapper.closest('p');
    // Formatting around a standalone image is not adjacent prose. Inspect text
    // outside this slot rather than its own hidden label/loading control.
    const beside=node=>node===wrapper?false:node.nodeType===3?Boolean(node.textContent.trim()):[...node.childNodes].some(beside);
    const proseBeside=paragraph&&[...paragraph.childNodes].some(node=>node!==wrapper&&(node.nodeType===3?node.textContent.trim():node.textContent.trim()||node.querySelector?.('.tsa-image-slot')));
    const compact=Boolean(wrapper.closest('td,th,.rich-row,.rich-saved-image-frame')||proseBeside);
    wrapper.dataset.imageDesign=compact?'compact':'wide';
    // Keep the existing fallback design unchanged; this refined context affects only
    // successfully loaded pixels and their responsive size.
    wrapper.dataset.imageSize=wrapper.closest('td,th,.rich-row,.rich-saved-image-frame')||(paragraph&&beside(paragraph))?'compact':'wide';
    const original=[...wrapper.childNodes];
    const image=doc.createElement('img');image.className='tsa-image-content';image.alt=alt;image.decoding='async';image.referrerPolicy='no-referrer';image.draggable=false;image.hidden=true;
    const loading=doc.createElement('span');loading.className='tsa-image-note';loading.textContent='Loading image…';loading.setAttribute('role','status');loading.hidden=true;
    const retryable=Boolean(wrapper.closest('.rich-saved-image-frame'));
    const fallback=doc.createElement(retryable?'button':'span');
    fallback.className='tsa-image-failure';fallback.hidden=true;
    if(retryable){fallback.type='button';fallback.dataset.retryImage='';}
    else fallback.setAttribute('role','img');
    fallback.setAttribute('aria-label',[retryable?'Retry image':'Image unavailable',alt].filter(Boolean).join(' · '));
    const failureCopy=doc.createElement('span');failureCopy.className='tsa-image-failure-copy';
    const failureLabel=doc.createElement('strong');failureLabel.textContent='Image unavailable';
    const failureDetail=doc.createElement('span');failureDetail.textContent=retryable?'Retry image':'The image could not be loaded.';
    failureCopy.append(failureLabel,failureDetail);fallback.append(failedImageArt(doc,compact),failureCopy);
    wrapper.append(image,loading,fallback);
    let state='deferred',mode='click',manual=false,disposed=false;
    const paint=()=>{
      wrapper.dataset.imageState=state;wrapper.setAttribute('aria-busy',String(state==='loading'));
      wrapper.classList.toggle('tsa-image-loaded',state==='loaded');wrapper.classList.toggle('tsa-image-failed',state==='failed');
      original.forEach(node=>{if(node.nodeType===1)node.hidden=state!=='deferred';});
      image.hidden=state!=='loaded'&&state!=='loading';loading.hidden=state!=='loading';fallback.hidden=state!=='failed';
    };
    const settle=()=>{
      if(disposed||state!=='loading'||image.getAttribute('src')!==source||!image.complete)return;
      const savedSize=!wrapper.dataset.savedRasterWidth || rich?.Assets?.savedRasterDimensions(image.naturalWidth,image.naturalHeight)
        && image.naturalWidth===Number(wrapper.dataset.savedRasterWidth) && image.naturalHeight===Number(wrapper.dataset.savedRasterHeight);
      state=image.naturalWidth>0&&image.naturalHeight>0&&savedSize?'loaded':'failed';
      if(!savedSize)image.removeAttribute('src');
      // The decoded aspect ratio sizes the display; original pixel dimensions
      // are not a display ceiling. CSS recalculates on reader/window resizing.
      if(state==='loaded')image.style.setProperty('--tsa-image-ratio',String(image.naturalWidth/image.naturalHeight));
      paint();
    };
    const cancel=()=>{image.removeAttribute('src');};
    const start=activated=>{
      if(disposed || (state!=='deferred' && !(activated && retryable && state==='failed')))return;
      if(state==='failed')image.removeAttribute('src');
      manual=activated;state='loading';image.loading=manual||/^data:/i.test(source)?'eager':'lazy';
      image.src=source;paint();if(image.complete)settle();
    };
    image.addEventListener('load',settle);image.addEventListener('error',settle);
    const controller={start,configure(value){
      if(disposed)return;const next=value==='auto'?'auto':'click';
      if(next==='click'&&mode==='auto'&&state==='loading'&&!manual){if(image.complete&&image.naturalWidth>0)settle();else{cancel();state='deferred';}}
      mode=next;
      if(mode==='auto'||/^data:/i.test(source))start(false);paint();
    },destroy(){disposed=true;cancel();image.removeEventListener('load',settle);image.removeEventListener('error',settle);image.remove();loading.remove();fallback.remove();original.forEach(node=>{if(node.nodeType===1)node.hidden=false;});wrapper.classList.remove('tsa-image-loaded','tsa-image-failed');wrapper.dataset.imageState='deferred';wrapper.removeAttribute('aria-busy');imageControllers.delete(wrapper);}};
    imageControllers.set(wrapper,controller);paint();return controller;
  }
  function mountSvgPreview(block, signal) {
    const pre=block.querySelector('pre'),code=pre?.querySelector('code');
    const toolbar=block.querySelector('.tsa-code-toolbar');
    if(!code||!toolbar)return null;
    const dataUrl=window.ThreadShelfSvgPreview?.parse(code.dataset.originalCode??code.textContent??'',block.dataset.svgFence);
    if(!dataUrl)return null;
    const doc=block.ownerDocument;
    const toggle=doc.createElement('button');toggle.type='button';toggle.className='tsa-svg-toggle';toggle.dataset.svgToggle='1';
    const preview=doc.createElement('div');preview.className='tsa-svg-preview';preview.hidden=true;
    const image=doc.createElement('img');image.alt='SVG preview';image.decoding='async';image.draggable=false;image.referrerPolicy='no-referrer';
    const failure=doc.createElement('p');failure.className='tsa-svg-error';failure.textContent='SVG preview unavailable. The original code is preserved.';failure.hidden=true;failure.setAttribute('role','status');
    preview.append(image,failure);block.append(preview);toolbar.insertBefore(toggle,toolbar.querySelector('[data-copy-code]'));
    let showing=false;
    const paint=()=>{
      block.dataset.svgView=showing?'svg':'code';pre.hidden=showing;preview.hidden=!showing;
      toggle.textContent=showing?'Code':'SVG';toggle.title=showing?'Show original code':'Show SVG preview';
      toggle.setAttribute('aria-label',toggle.title);toggle.setAttribute('aria-pressed',String(showing));
    };
    // The original code node and its Copy path remain untouched in both views.
    // User SVG is loaded only as an image, never injected into application DOM.
    toggle.addEventListener('click',event=>{event.preventDefault();showing=!showing;if(showing&&!image.hasAttribute('src'))image.src=dataUrl;paint();},{signal});
    image.addEventListener('error',()=>{image.hidden=true;failure.hidden=false;},{signal});
    for(const name of ['click','auxclick','contextmenu','dragstart'])preview.addEventListener(name,event=>{event.preventDefault();event.stopPropagation();},{signal});
    paint();
    return {destroy(){image.removeAttribute('src');preview.remove();toggle.remove();pre.hidden=false;delete block.dataset.svgView;}};
  }
  function mountHtmlPreview(block,client,signal) {
    const code=block.querySelector('pre code'),toolbar=block.querySelector('.tsa-code-toolbar');
    if(!code||!toolbar||!window.TSHTMLPreviewValidation?.validHtmlPreview(code.dataset.originalCode??code.textContent??'',block.dataset.htmlFence))return null;
    const toggle=document.createElement('button');toggle.type='button';toggle.dataset.toggleHtml='1';toggle.className='tsa-html-toggle';toggle.textContent='Render';toggle.title='Render isolated HTML preview';toggle.setAttribute('aria-pressed','false');
    const node=document.createElement('div');node.className='tsa-html-preview';node.hidden=true;node.setAttribute('role','region');node.setAttribute('aria-label','Isolated HTML preview');
    block.append(node);toolbar.insertBefore(toggle,toolbar.querySelector('[data-copy-code]'));
    toggle.addEventListener('click',event=>{event.preventDefault();void client.toggle(block);},{signal});
    return {destroy(){node.remove();toggle.remove();}};
  }
  function bind(container,options={}) {
    const controller=new AbortController();let disposed=false;
    const htmlPreviews=window.TSAHtmlPreviewClient?new window.TSAHtmlPreviewClient(container):null;
    htmlPreviews?.setExternalResources(options.htmlPreviewExternal!==false);
    const alive=()=>!disposed&&container.isConnected;
    let themeQueued=false;
    const queueDiagrams=()=>{diagramQueue=diagramQueue.catch(()=>{}).then(()=>diagrams(container,alive));return diagramQueue;};
    const localSources=new Map();container.querySelectorAll('[data-source-key]').forEach(element=>{const key=element.dataset.sourceKey;if(sources.has(key))localSources.set(key,sources.get(key));});
    const disposeCharts=rich?.Interactions?.mountChartInteractions(container);
    const disposeWidgets=rich?.Renderer?.mountLocalWidgetInteractions(container,{
      renderMarkdown:basicMarkdown,
      renderCode,
      context:widget=>localSources.get(widget.closest('[data-source-key]')?.dataset.sourceKey)?.richContext || {},
      copyText:async text=>{
        const copied=await clipboard(text,options.copy);
        if(copied===false)throw new Error('Clipboard access was denied.');
      },
    });
    unlinkImages(container);
    container.querySelectorAll('.tsa-code-block').forEach(block=>{
      codePresentationOptions.set(block,{codeWrap:options.codeWrap===true,codeLineNumbers:options.codeLineNumbers===true});
      block.querySelectorAll('pre').forEach(pre=>applyCodeBlockPresentation(pre,codePresentationOptions.get(block)));
    });
    const mountedImages=[...container.querySelectorAll('.tsa-image-slot')].map(mountImage).filter(Boolean);
    const mountedSvg=[...container.querySelectorAll('.tsa-code-block[data-svg-fence]')].map(block=>mountSvgPreview(block,controller.signal)).filter(Boolean);
    const mountedHtml=htmlPreviews?[...container.querySelectorAll('.tsa-code-block[data-html-fence]')].map(block=>mountHtmlPreview(block,htmlPreviews,controller.signal)).filter(Boolean):[];
    const configureImages=(settings={})=>mountedImages.forEach(image=>image.configure(settings.imageMode));
    configureImages(options);
    // Capture before generic link handling, including auxiliary activation and
    // any later app-created wrappers. Image content must never open a browser.
    for (const eventName of ['click','auxclick','contextmenu','dragstart']) container.addEventListener(eventName,event=>{
      const target=event.target instanceof Element?event.target:null;
      const image=target?.closest('.tsa-image-slot');
      if(!image||!container.contains(image))return;
      event.preventDefault();event.stopPropagation();
      if(eventName==='click'&&target.closest('[data-load-image],[data-retry-image]')) imageControllers.get(image)?.start(true);
    },{signal:controller.signal,capture:true});
    container.addEventListener('click',async event=>{
      const target=event.target instanceof Element?event.target:null;if(!target)return;
      const toggle=target.closest('[data-mermaid-toggle]');
      if(toggle&&container.contains(toggle)){
        event.preventDefault();const block=toggle.closest('.tsa-code-block'),state=mermaidStates.get(block);
        if(state?.repaired){state.mode=state.mode==='repaired'?'original':'repaired';toggle.disabled=true;try{await queueDiagrams();}finally{if(!disposed)toggle.disabled=false;}}return;
      }
      const copy=target.closest('[data-copy-code],[data-copy-message],[data-copy-repaired]');
      if(copy&&container.contains(copy)){
        event.preventDefault();const block=copy.closest('.tsa-code-block'),state=mermaidStates.get(block);
        const text=copy.hasAttribute('data-copy-repaired')?state?.repaired||'':copy.hasAttribute('data-copy-code')?state?.original??block?.querySelector('code')?.dataset.originalCode??block?.querySelector('code')?.textContent??'':localSources.get(copy.closest('[data-source-key]')?.dataset.sourceKey)?.content||'';
        try{await clipboard(text,options.copy);status(copy,'Copied');}catch{status(copy,'Copy failed');}return;
      }
      const link=target.closest('a[href]');if(link&&container.contains(link)){const url=safeUrl(link.getAttribute('href'));event.preventDefault();if(!url)return;if(options.openExternal){try{await options.openExternal(url);}catch{link.title='Could not open this link';}}else window.open(url,'_blank','noopener,noreferrer');}
    },{signal:controller.signal});
    const mathReady=rich?.Math?.renderMathPlaceholders(container)||Promise.resolve();
    const firstDiagrams=queueDiagrams();
    const themeObserver=new MutationObserver(()=>{
      if(disposed||themeQueued)return;themeQueued=true;
      diagramQueue=diagramQueue.catch(()=>{}).then(async()=>{themeQueued=false;if(alive())await diagrams(container,alive);});
    });
    themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    const dispose=()=>{disposed=true;htmlPreviews?.destroy();mountedHtml.forEach(preview=>preview.destroy());controller.abort();themeObserver.disconnect();disposeCharts?.();disposeWidgets?.();mountedImages.forEach(image=>image.destroy());mountedSvg.forEach(svg=>svg.destroy());localSources.clear();};
    dispose.ready=Promise.allSettled([mathReady,firstDiagrams]);
    dispose.configureImages=configureImages;dispose.closeHtmlPreviews=()=>htmlPreviews?.closeAll();
    return dispose;
  }
  window.TSAContent=Object.freeze({renderThread,normalize,markdown,plainText,bind,safeUrl,safeImageSource,markMatches,escapeHtml:escape});
})();

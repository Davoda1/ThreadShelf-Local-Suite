import assert from 'node:assert/strict';

// Measure glyphs inside the real message body at its intended pane position.
export async function testMessageBodyLayout(page) {
  const results = [];
  for (const role of ['user', 'thinking', 'assistant', 'system', 'tool']) {
    for (const state of ['fits', 'unscrolled', 'scrolled']) {
      const observed = await page.evaluate(async ({role, state}) => {
        const marker = 'Final visible line 4937.';
        const first = role === 'thinking' ? '1. Ordered step' : '## Opening heading';
        const paragraphs = Array.from({length: 55}, (_, i) => 'Reading paragraph ' + (i + 1) + '.').join('\n\n');
        const text = [first, ...(state === 'scrolled' ? [paragraphs] : []), '**' + marker + '**'].join('\n\n');
        const key = 'layout-' + role + '-' + state;
        const turn = role === 'user' || role === 'thinking' ? {[role]: text} : {source_role: role, ai: text};
        const turns = state === 'unscrolled' ? [turn, {ai: paragraphs}] : [turn];
        reader.setSettings({compact: true, animations: false});
        await reader.show({id: key, title: key, turns}, {key});
        reader.start();
        const article = reader.content.querySelector('.message.' + role);
        const viewport = article.querySelector('.message-content-viewport');
        const body = viewport.querySelector('.message-content');
        const toggle = article.querySelector('[data-toggle-message-collapse]');
        if (toggle && !toggle.hidden && !toggle.disabled && toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
        const tail = body.querySelector('strong');
        if (tail?.textContent !== marker) throw Error('Missing terminal marker in ' + key);
        const range = document.createRange();
        range.selectNodeContents(tail);
        const pane = reader.content;
        if (state === 'scrolled') pane.scrollTop += range.getBoundingClientRect().bottom - pane.getBoundingClientRect().bottom + 20;
        const before = range.getBoundingClientRect();
        const paneBounds = pane.getBoundingClientRect();
        const outerCrop = Math.max(0, before.bottom - paneBounds.bottom, paneBounds.top - before.top);
        const crop = () => {
          const outer = viewport.getBoundingClientRect();
          const last = range.getBoundingClientRect();
          return Math.max(0, last.bottom - outer.bottom, outer.top - last.top);
        };
        const originalCrop = crop();
        // Exercise a content-size change even before ResizeObserver's next delivery.
        const growth = document.createElement('div');
        growth.style.height = '75px';
        tail.parentElement.before(growth);
        return {role, state, originalCrop, afterGrowthCrop: crop(), outerCrop,
          paneOverflows: pane.scrollHeight > pane.clientHeight + 1, paneOffset: pane.scrollTop,
          hasToggle: Boolean(toggle && !toggle.hidden && !toggle.disabled)};
      }, {role, state});
      const note = role + ', ' + state;
      assert.ok(observed.originalCrop <= 1, 'Original glyph is inside the message viewport: ' + note);
      assert.ok(observed.afterGrowthCrop <= 1, 'Late layout stays fully visible inside the body: ' + note);
      assert.ok(observed.outerCrop <= 1, 'Tail reached its intended reading-pane position: ' + note);
      assert.equal(observed.paneOverflows, state !== 'fits', note);
      assert.equal(observed.hasToggle, role === 'thinking' || (role === 'user' && state === 'scrolled'), note);
      if (state === 'scrolled') assert.ok(observed.paneOffset > 0, note);
      else assert.equal(observed.paneOffset, 0, note);
      results.push(observed);
    }
  }
  for (const lines of [14, 15, 16]) {
    const observed = await page.evaluate(async (lines) => {
      const key = 'prompt-threshold-' + lines;
      const prompt = [...Array(lines - 1).fill('A short line.'), '**Final line.**'].join('  \n');
      await reader.show({id: key, turns: [{user: prompt}]}, {key});
      const message = reader.content.querySelector('.message.user');
      const toggle = message.querySelector('.prompt-expand-bar');
      const initiallyCollapsed = message.classList.contains('is-prompt-collapsed');
      if (initiallyCollapsed) toggle.click();
      const viewport = message.querySelector('.message-content-viewport');
      const range = document.createRange();
      range.selectNodeContents(viewport.querySelector('strong'));
      return {lines, initiallyCollapsed, hasToggle: !toggle.hidden,
        crop: range.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom};
    }, lines);
    assert.equal(observed.hasToggle, lines > 15);
    assert.equal(observed.initiallyCollapsed, lines > 15);
    assert.ok(observed.crop <= 1, 'Full final line at the compact threshold: ' + lines);
    results.push(observed);
  }
  return results;
}

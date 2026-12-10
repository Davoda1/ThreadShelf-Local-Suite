(() => {
  'use strict';
  const key = 'threadshelf-manual-theme';
  const media = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const offline = location.protocol === 'file:';
  const modes = ['system', 'light', 'dark'];
  let storage;
  try { storage = window.localStorage; } catch {}
  let preference = 'system';
  function apply(value) {
    preference = modes.includes(value) ? value : 'system';
    if (preference === 'system') delete root.dataset.manualTheme;
    else root.dataset.manualTheme = preference;
    const select = document.getElementById('manual-theme');
    if (select) select.value = preference;
    window.dispatchEvent(new Event('manual-theme-change'));
  }
  function stored() {
    try { return storage?.getItem(key); } catch { return null; }
  }
  function carry(url) {
    url.searchParams.set('appearance', preference);
    return url;
  }
  apply((offline && new URL(location.href).searchParams.get('appearance')) || stored());
  if (offline) {
    // File origins can scope storage to one document. Keep relative offline navigation portable.
    const addPreference = event => {
      const link = event.target.closest?.('a[href]');
      if (!link || link.hasAttribute('download') || link.getAttribute('href').startsWith('#')) return;
      const url = new URL(link.href);
      if (url.protocol === 'file:' && /\.html$/i.test(url.pathname)) link.href = carry(url).href;
    };
    document.addEventListener('click', addPreference, true);
    document.addEventListener('auxclick', addPreference, true);
    document.addEventListener('contextmenu', addPreference, true);
  }
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('manual-theme');
    if (!select) return;
    select.value = preference;
    select.parentElement.hidden = false;
    select.addEventListener('change', () => {
      apply(select.value);
      try { storage?.setItem(key, preference); } catch {}
      if (offline) {
        try { history.replaceState(null, '', carry(new URL(location.href))); } catch {}
      }
    });
  });
  media.addEventListener('change', () => {
    if (preference === 'system') window.dispatchEvent(new Event('manual-theme-change'));
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(stored());
  });
})();

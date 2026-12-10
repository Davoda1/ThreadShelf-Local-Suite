#!/usr/bin/env python3
"""Rebuild the shared, data-only renderer with the included Reader modules and export icon data.

No network or JavaScript execution is required. The host supplies Marked;
the desktop reader retains its existing English math labels.
"""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
source = root / 'reader-source' / 'shared'
# The vendored files are ES modules. Resolve their declared named imports in
# dependency order so an upstream import change cannot silently lose a binding.
modules = [
    ('saved-raster-assets', 'Assets'),
    ('grok-renderer', 'Grok'),
    ('rich-chart-interactions', 'Interactions'),
    ('rich-charts', 'Charts'),
    ('safe-html', 'SafeHtml'),
    ('rich-expressions', 'Expressions'),
    ('rich-products', 'Products'),
    ('rich-form-models', 'FormModels'),
    ('rich-form-controls', 'FormControls'),
    ('rich-export-blocks', 'ExportBlocks'),
    ('rich-parser', 'Parser'),
    ('image-request', 'ImageRequest'),
    ('rich-context', 'Context'),
    ('official-icon-data', 'IconData'),
    ('official-icons', 'Icons'),
    ('rich-renderer', 'Renderer'),
    ('math', 'Math'),
    ('mermaid-repair', 'Repair'),
]
module_api = {}
import_statement = re.compile(r"^import\s*\{([\w,\s]+)\}\s*from\s*['\"]([^'\"]+)['\"];[ \t]*\n", re.M)

def link_import(match):
    names = [name.strip() for name in match[1].split(',') if name.strip()]
    specifier = match[2]
    if specifier == 'marked' and names == ['marked']:
        return 'const marked = window.marked;\n'
    if specifier == './locale.js' and names == ['tr']:
        return 'const tr = key => key;\n'
    if specifier not in module_api:
        raise ValueError(f'{filename}: unresolved or out-of-order import {specifier}')
    target, available = module_api[specifier]
    if not set(names) <= available:
        raise ValueError(f'{filename}: missing exports from {specifier}: {set(names) - available}')
    return 'const {' + ', '.join(names) + '} = window.TSARich.' + target + ';\n'

parts = ['/* ThreadShelf shared renderer. Reader code copyright (c) 2026 davoda1, MIT, see vendor/licenses/Reader-MIT.txt. Static export icon assets: see vendor/licenses/Export-Viewer-Notices.txt. */\nwindow.TSARich=Object.create(null);']
for filename, namespace in modules:
    text = (source / (filename + '.js')).read_text(encoding='utf-8')
    exports = re.findall(r'^export (?:async )?(?:function|const) (\w+)', text, re.M)
    text = import_statement.sub(link_import, text)
    text = re.sub(r'^export (?=(?:async )?(?:function|const)\b)', '', text, flags=re.M)
    if re.search(r'^(?:import|export)\s', text, re.M):
        raise ValueError('Unsupported module syntax: ' + filename)
    parts.append('/* '+filename+'.js */\n(function(){\n\'use strict\';\n'+text+'\nwindow.TSARich.'+namespace+'=Object.freeze({'+','.join(exports)+'});\n})();')
    module_api['./' + filename + '.js'] = (namespace, set(exports))
(root / 'reader-rich.js').write_text('\n\n'.join(parts)+'\n', encoding='utf-8')
# Inline the Reader's local layout import as the standalone HTML demo has no
# stylesheet directory from which to resolve relative paths.
layout = (source / 'rich-layout.css').read_text(encoding='utf-8')
control_import = "@import './rich-form-controls.css';"
if layout.count(control_import) != 1:
    raise ValueError('Unexpected shared form stylesheet imports')
layout = layout.replace(control_import, (source / 'rich-form-controls.css').read_text(encoding='utf-8'), 1)
css = '\n\n'.join([layout] + [(source / name).read_text(encoding='utf-8') for name in ('rich-charts.css','grok-renderer.css')])
(root.parent / 'renderer' / 'rich-compat.css').write_text(css, encoding='utf-8')
print('Rebuilt vendor/reader-rich.js and renderer/rich-compat.css')

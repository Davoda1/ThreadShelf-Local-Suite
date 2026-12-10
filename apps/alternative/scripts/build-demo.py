#!/usr/bin/env python3
"""Create one offline HTML file from the exact application renderer."""
from pathlib import Path
import argparse
from html import escape
import json
import re
ROOT=Path(__file__).resolve().parent.parent
VERSION=json.loads((ROOT/'package.json').read_text(encoding='utf-8'))['version']
def local_file(value):
    path=(ROOT/'renderer'/value).resolve()
    if not path.is_relative_to(ROOT):
        raise ValueError('Asset leaves application root')
    return path.read_text(encoding='utf-8')
def inline_script(value):
    code=local_file(value)
    if value.endswith('/math-config.js'):
        # The trusted components are embedded in the same following script.
        # Register assistive MathML before the combined component's asynchronous
        # startup, avoiding any URL fetch in the standalone HTML.
        original="load: ['a11y/assistive-mml']"
        if original not in code:
            raise ValueError('Unexpected MathJax component configuration')
        code=code.replace(original, 'load: []', 1)
    if value.endswith('/mathjax-tex-svg.js'):
        for name in ['mathjax-assistive-mml.js']:
            code+='\n'+(ROOT/'vendor'/name).read_text(encoding='utf-8')
        code+="\nMathJax.loader.preLoaded('a11y/assistive-mml');\n"
    return re.sub(r'</script', r'<\\/script', code, flags=re.I)

def build(output):
    html=(ROOT/'renderer/index.html').read_text(encoding='utf-8')
    tts=(ROOT/'scripts/preview-tts.mjs').read_text(encoding='utf-8').replace('export function createTtsPreview()', 'function createTtsPreview()', 1)
    tts+='\nwindow.__THREADSHELF_TTS_PREVIEW=createTtsPreview();\n'
    html=html.replace('<script src="tts.js"></script>', '<script>\n'+re.sub(r'</script', r'<\\/script', tts, flags=re.I)+'\n</script><script src="tts.js"></script>')
    html=re.sub(r'<link\s+rel="stylesheet"\s+href="([^"]+)"\s*/?>',lambda m:'<style>\n'+local_file(m[1]).replace('</style','<\\/style')+'\n</style>',html)
    html=re.sub(r'<script\s+src="([^"]+)"\s*></script>',lambda m:'<script>\n'+inline_script(m[1])+'\n</script>',html)
    html=html.replace("script-src 'self'", "script-src 'unsafe-inline'")
    html=html.replace(' · Built-in guides and sample conversations',' · TTS test tone · No network requests')
    lucide_license=(ROOT/'licenses/Lucide-ISC.txt').read_text(encoding='utf-8')
    if '--' in lucide_license:
        raise ValueError('Lucide license cannot be embedded verbatim in an HTML comment')
    before,closing,after=html.rpartition('</body>')
    if not closing:
        raise ValueError('The demo has no closing body element')
    viewer_notices='\n\n'.join((ROOT/'vendor'/'licenses'/name).read_text(encoding='utf-8') for name in ('OpenAI-Apps-SDK-UI-MIT.txt', 'Lucide-0.456.0-ISC.txt', 'Export-Viewer-Notices.txt'))
    html=before+'<!-- Lucide icon license\n'+lucide_license+'\n-->\n<template id="viewer-icon-notices"><pre>'+escape(viewer_notices)+'</pre></template>\n'+closing+after
    if re.search(r'<script[^>]+src=|<link[^>]+rel="stylesheet"',html):
        raise ValueError('The demo still has external code or stylesheet dependencies')
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_bytes(html.encode('utf-8'))
    print(output)
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=ROOT/f'dist/ThreadShelf-Local-Alternative-{VERSION}-Demo.html')
    build(parser.parse_args().output.resolve())

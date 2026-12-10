#!/usr/bin/env python3
"""Verify shipped icon geometry against the pinned Apps SDK UI and lucide-react sources."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
JSX_ATTRIBUTES = {
    'fillRule': 'fill-rule', 'clipRule': 'clip-rule', 'clipPath': 'clip-path',
    'strokeWidth': 'stroke-width', 'strokeLinecap': 'stroke-linecap', 'strokeLinejoin': 'stroke-linejoin',
    'fillOpacity': 'fill-opacity', 'strokeOpacity': 'stroke-opacity', 'stopColor': 'stop-color',
    'stopOpacity': 'stop-opacity', 'xlinkHref': 'xlink:href', 'className': 'class',
    'colorInterpolationFilters': 'color-interpolation-filters', 'strokeMiterlimit': 'stroke-miterlimit',
    'strokeDasharray': 'stroke-dasharray', 'strokeDashoffset': 'stroke-dashoffset',
}


def attributes(items):
    return {JSX_ATTRIBUTES.get(key, key): str(value) for key, value in items}


def svg_tree(node):
    text = [node.text.strip()] if node.text and node.text.strip() else []
    return [node.tag, attributes(node.attrib.items()), *text, *map(svg_tree, node)]


def sdk_icon(source):
    svg = re.search(r'<svg\b[\s\S]*?</svg>', source)[0]
    svg = re.sub(r'\s*\{\.\.\.props\}', '', svg)
    svg = re.sub(r'=\{([\d.\-]+)\}', r'="\1"', svg)
    return svg_tree(ET.fromstring(svg))


def js_data(source):
    return json.loads(re.sub(r'([{,]\s*)(\w+)\s*:', r'\1"\2":', source))


def lucide_root(package):
    source = (package / 'dist/esm/defaultAttributes.js').read_text(encoding='utf-8')
    values = js_data(re.search(r'defaultAttributes = (\{[\s\S]*?\});', source)[1])
    if values.pop('xmlns') != 'http://www.w3.org/2000/svg':
        raise ValueError('Unexpected source SVG namespace')
    # The viewer supplies scalable dimensions and the same stroke settings as Lucide.
    values.update(width='1em', height='1em')
    return attributes(values.items())


def lucide_icon(source, root_attrs):
    entries = js_data(re.search(r'createLucideIcon\("[^"]+", (\[[\s\S]+\])\);', source)[1])
    return ['svg', root_attrs, *[[tag, attributes((k, v) for k, v in props.items() if k != 'key')]
                                 for tag, props in entries]]


def verify(sdk, lucide):
    reader = ROOT / 'apps/reader'
    manifest = json.loads((reader / 'licenses/Viewer-Icon-Provenance.json').read_bytes())
    alternative = ROOT / 'apps/alternative'
    shared_files = [
        ('src/reader/official-icon-data.js', 'vendor/official-icon-data.js'),
        ('licenses/Viewer-Icon-Provenance.json', 'vendor/licenses/Viewer-Icon-Provenance.json'),
        ('licenses/Export-Viewer-Notices.txt', 'vendor/licenses/Export-Viewer-Notices.txt'),
        *[('src/desktop/' + name, 'core/' + name) for name in
          ('extract-viewer-icons.py', 'viewer-icon-extraction-map.json', 'local-icon-catalogue.cjs')],
    ]
    for reader_path, alternative_path in shared_files:
        if (reader / reader_path).read_bytes() != (alternative / alternative_path).read_bytes():
            raise ValueError(f'The applications disagree on {reader_path}')
    graph = (reader / 'src/reader/official-icon-data.js').read_bytes()
    if hashlib.sha256(graph).hexdigest() != manifest['publicGraphSHA256']:
        raise ValueError('Public graph checksum mismatch')
    section = graph.split(b'export const iconShapes = [\n', 1)[1].split(b'];\n', 1)[0]
    rows = [json.loads(line.removesuffix(b',')) for line in section.splitlines()]
    if set(manifest['shapes']) != {str(index) for index, row in enumerate(rows) if row is not None}:
        raise ValueError('The origin manifest does not cover every shipped shape')
    defaults = lucide_root(lucide)
    counts = {'apps-sdk-ui': 0, 'package': 0}
    for index, path in manifest['shapes'].items():
        source, relative = path.split('/', 1)
        folder = {'apps-sdk-ui': sdk, 'package': lucide}[source]
        text = (folder / relative).read_text(encoding='utf-8')
        tree = sdk_icon(text) if source == 'apps-sdk-ui' else lucide_icon(text, defaults)
        if tree != rows[int(index)][2]:
            raise ValueError(f'Geometry differs for shape {index} in {path}')
        counts[source] += 1
    if counts != {'apps-sdk-ui': 745, 'package': 1535} or rows.count(None) != 177:
        raise ValueError('Unexpected number of public or device-only shapes')
    print('Verified 745 OpenAI Apps SDK UI and 1,535 Lucide shapes; 177 reserved slots.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('sdk', type=Path, help='Pinned openai/apps-sdk-ui checkout')
    parser.add_argument('lucide', type=Path, help='Unpacked pinned lucide-react npm package directory')
    args = parser.parse_args()
    verify(args.sdk, args.lucide)

#!/usr/bin/env python3
"""Read the 177 locally supplied icon shapes from a recognized export viewer."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
from urllib.parse import unquote_to_bytes


OPENING = b'<script type="module" crossorigin>'
CLOSING = b'</script>'
PREFIX_LIMIT = 2 * 1024 * 1024
MODULE_LIMIT = 32 * 1024 * 1024


def digest(data):
    return hashlib.sha256(data).hexdigest()


def recognized_module(viewer, metadata):
    length = metadata['moduleBytes']
    if not 0 < length <= MODULE_LIMIT or not viewer.is_file():
        raise ValueError('Select an export viewer HTML file.')
    with viewer.open('rb') as stream:
        prefix = stream.read(PREFIX_LIMIT)
        position = prefix.find(OPENING)
        if position >= 0:
            stream.seek(position + len(OPENING))
            bundle = stream.read(length)
            if stream.read(len(CLOSING)) == CLOSING and digest(bundle) == metadata['moduleSha256']:
                return bundle
    raise ValueError('This export viewer version is not recognized.')


def extract(viewer, graph, mapping):
    metadata = json.loads(mapping.read_bytes())
    if metadata['schema'] != 1 or digest(graph.read_bytes()) != metadata['publicGraphSha256']:
        raise ValueError('The installed icon catalogue and import map do not match.')
    bundle = recognized_module(viewer, metadata)
    sources = [bundle]
    for offset, length in metadata['svgPayloads']:
        sources.append(unquote_to_bytes(bundle[offset:offset + length]))

    def value(reference):
        operation = reference[0]
        if type(operation) is int:
            source, offset, length = reference
            return sources[source][offset:offset + length].decode('utf-8')
        if operation == 'scopedVendorId':
            # This identifier was assigned by the original static SVG converter.
            return 'v-kakao-komi-extracted-komi-instance'
        text = value(reference[1])
        if operation == 'decimal':
            return text.replace('.', '0.', 1)
        if operation == 'id':
            return '@@instance@@' + text
        if operation == 'href':
            return '#@@instance@@' + text
        if operation == 'url':
            return 'url(#@@instance@@' + text + ')'
        raise ValueError('Unrecognized icon map instruction.')

    def node(instructions):
        tag, attributes, *children = instructions
        return [tag, {name: value(ref) for name, ref in attributes},
                *[value(child['text']) if isinstance(child, dict) else node(child) for child in children]]

    rows = [[slot, [cost, scoped_ids, node(elements)]]
            for slot, cost, scoped_ids, elements in metadata['entries']]
    encoded = json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    if len(rows) != 177 or digest(encoded) != metadata['rowsSha256']:
        raise ValueError('The local icon shapes did not pass verification.')
    return encoded


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('viewer', type=Path)
    parser.add_argument('--graph', required=True, type=Path)
    parser.add_argument('--map', required=True, type=Path)
    args = parser.parse_args()
    try:
        sys.stdout.buffer.write(extract(args.viewer, args.graph, args.map))
    except (OSError, ValueError, RecursionError, KeyError, IndexError, TypeError) as error:
        print(str(error) if isinstance(error, ValueError) else 'Unable to read or verify the local icon catalogue.', file=sys.stderr)
        sys.exit(1)

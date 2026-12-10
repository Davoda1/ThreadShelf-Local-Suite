import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRichSpan, prepareRichMarkdown } from '../src/reader/rich-parser.js';

const drawing = shapes => '<svg viewBox="0 0 120 120">' + shapes + '</svg>';

test('finite loop coordinates produce complete path geometry and anchored labels in independent drawings', () => {
  const curves = drawing('{#each [1,2] as n,i}<path d={`M ${76+i*9} ${76-i*8} Q ${90+i*10} 90 ${76+i*9} ${104+i*8}`} strokeDasharray="4 4"/>{/each}<text x="60" y="60" textAnchor="middle">Center</text>');
  const segments = drawing('{#each [12,24] as y}<path d={`M0 ${y} L80 ${y+2}`} stroke-dasharray="2.5, 5, 1"/>{/each}<text x="80" y="30" text-anchor="end">Edge</text>');
  const [a, b] = [curves, segments].map(source => parseRichSpan(source).children);
  assert.deepEqual(a.slice(0,2).map(node => node.attrs.d), ['M 76 76 Q 90 90 76 104','M 85 68 Q 100 90 85 112']);
  assert.deepEqual(b.slice(0,2).map(node => node.attrs.d), ['M0 12 L80 14', 'M0 24 L80 26']);
  assert.equal(a[0].attrs.strokeDasharray, '4 4');
  assert.equal(b[0].attrs['stroke-dasharray'], '2.5, 5, 1');
  assert.equal(a[2].attrs.textAnchor, 'middle');
  assert.equal(b[2].attrs['text-anchor'], 'end');
});

test('invalid SVG templates, coordinates, aliases and paint patterns preserve the original source', () => {
  for (const shape of [
    '<path d={window.value}/>', '<path d={`M0 0 L${"12"} 2`}/>', '<path d={`M0 0 L${999999} 2`}/>',
    '<path d={`M0 0 L${window.x} 2`}/>', '<path d={`M0 0 L${1} bad`}/>',
    '<path d="M0 0 L1 1" stroke-dasharray="1 -1"/>', '<path d="M0 0 L1 1" stroke-dasharray="1,,2"/>',
    '<path d="M0 0 L1 1" strokeDasharray="2" stroke-dasharray="3"/>',
    '<text text-anchor="left">Label</text>', '<text text-anchor="end" textAnchor="start">Label</text>',
    '<path d="M0 0 L1 1" stroke-dasharray="' + '1 '.repeat(33) + '"/>',
  ]) {
    const source = drawing(shape);
    assert.throws(() => parseRichSpan(source), SyntaxError, shape);
    assert.equal(prepareRichMarkdown(source).content, source);
  }
});

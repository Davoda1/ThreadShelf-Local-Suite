#!/usr/bin/env node
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { prepareTransformersPrivacy } from './transformers-privacy-patches.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));
await prepareTransformersPrivacy();
const tests = (await readdir(path.join(root, 'tests')))
  .filter(name => name.endsWith('.test.mjs') && !/(?:browser|electron|ui)[.-]test\.mjs$/.test(name))
  .sort().map(name => path.join('tests', name));
if (!tests.length) throw new Error('No unit or integration tests found in tests/*.test.mjs.');
// The parser deliberately enforces wall-clock budgets. Bound test workers so
// independent CPU-heavy suites do not consume those budgets by descheduling.
const options = process.argv.slice(2);
if (!options.some(option => option === '--test-concurrency' || option.startsWith('--test-concurrency='))) {
  options.unshift('--test-concurrency=2');
}
const result = spawnSync(process.execPath, ['--test', ...options, ...tests, 'tts/test.cjs'], { cwd: root, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

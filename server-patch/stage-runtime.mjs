#!/usr/bin/env node
// Copyright (c) 2026 davoda1. MIT.
import fs from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const suite = path.dirname(here);
const locks = path.join(here, 'stable-deps');
const artifact = 'transformers-4.3.2-onnx-1.31.1.tgz';
const vendor = path.join(suite, 'apps', 'reader', 'vendor', 'transformers', artifact);
const stable = /^\d+\.\d+\.\d+(?:\+[A-Za-z0-9.-]+)?$/;
const onnx = new Set(['onnxruntime-common', 'onnxruntime-node', 'onnxruntime-web']);
const enhanced = 'fdd3f9b1a6ee902e7d218981a2ef405ea5f21875';

function run(exe, args, options = {}) {
  const result = spawnSync(exe, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(exe)} returned ${result.status ?? result.signal}`);
  return result.stdout?.trim();
}

async function verifyGraph() {
  const lock = JSON.parse(await fs.readFile(path.join(locks, 'package-lock.json')));
  const pkg = JSON.parse(await fs.readFile(path.join(locks, 'package.json')));
  const root = lock.packages[''];
  for (const key of ['dependencies', 'devDependencies'])
    if (!isDeepStrictEqual(root[key], pkg[key])) throw new Error('Package manifest and lock disagree.');
  const found = new Set();
  for (const [location, entry] of Object.entries(lock.packages)) {
    if (!stable.test(entry.version)) throw new Error(`Prerelease or unresolved version at ${location}`);
    if (!location) continue;
    const name = location.split('node_modules/').at(-1);
    if (onnx.has(name)) {
      if (entry.version !== '1.31.1') throw new Error(`Unexpected ONNX package at ${location}`);
      found.add(name);
    }
    const local = location === 'node_modules/@huggingface/transformers';
    if (local ? entry.resolved !== 'file:' + artifact : !entry.resolved?.startsWith('https://registry.npmjs.org/'))
      throw new Error(`Unexpected package origin at ${location}`);
    if (!/^sha512-[A-Za-z0-9+/]+=*$/.test(entry.integrity ?? '')) throw new Error(`Missing SHA-512 at ${location}`);
  }
  if (found.size !== onnx.size) throw new Error('Missing required ONNX package');
  const bytes = await fs.readFile(vendor);
  if (createHash('sha256').update(bytes).digest('hex') !== 'd34cf2a3c39ffa5e30941fa7d33eb58845a6b8e614caf2624e65fbe914120e52')
    throw new Error('Unsupported Transformers distribution in the Suite checkout.');
  const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
  if (integrity !== lock.packages['node_modules/@huggingface/transformers'].integrity)
    throw new Error('The Suite Transformers tarball does not match the stable lock.');
}

async function verifyInstalled(target) {
  const expected = JSON.parse(await fs.readFile(path.join(locks, 'package-lock.json'))).packages;
  const installed = JSON.parse(await fs.readFile(path.join(target, 'node_modules', '.package-lock.json'))).packages;
  for (const [location, entry] of Object.entries(installed)) {
    const known = expected[location];
    if (!known || entry.version !== known.version || entry.integrity !== known.integrity)
      throw new Error(`Installed package differs from the stable graph: ${location}`);
  }
  for (const name of ['@huggingface/transformers', ...onnx, 'multer', '@lancedb/lancedb']) {
    const location = 'node_modules/' + name;
    const manifest = JSON.parse(await fs.readFile(path.join(target, location, 'package.json')));
    if (!installed[location] || manifest.version !== expected[location].version)
      throw new Error(`Missing or inconsistent installed version: ${name}`);
  }
  const report = JSON.parse(await fs.readFile(path.join(path.dirname(vendor), 'build-report.json')));
  for (const { file, sha256 } of report.bundles) {
    const entry = path.join(target, 'node_modules/@huggingface/transformers/dist', file);
    if (createHash('sha256').update(await fs.readFile(entry)).digest('hex') !== sha256)
      throw new Error(`Installed Transformers entry differs from its externalized build: ${file}`);
  }
}

async function stage(target) {
  const pkg = JSON.parse(await fs.readFile(path.join(target, 'package.json')));
  if (pkg.name === 'threadshelf-enhanced' && pkg.version === '1.5.0') {
    const git = (...args) => run('git', ['-C', target, ...args], { encoding: 'utf8', stdio: 'pipe' });
    if (git('rev-parse', 'HEAD') !== enhanced || git('status', '--porcelain', '--untracked-files=no'))
      throw new Error('Enhanced integration requires the exact clean 1.5.0 source.');
  } else {
    run(process.execPath, [path.join(here, 'manage.mjs'), 'check', target]);
  }
  const modules = path.join(target, 'node_modules');
  const guard = path.join(target, '.threadshelf-stable-runtime.lock');
  await fs.mkdir(guard);
  try {
    try {
      await fs.lstat(modules);
      throw new Error('This checkout already has node_modules. Use a clean checkout for staging.');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const stage = await fs.mkdtemp(path.join(target, '.threadshelf-runtime-'));
    try {
      for (const name of ['package.json', 'package-lock.json'])
        await fs.copyFile(path.join(locks, name), path.join(stage, name));
      await fs.copyFile(vendor, path.join(stage, artifact));
      run(process.execPath, [path.join(suite, 'tools', 'npm.mjs'), '--', 'ci', '--include=dev', '--ignore-scripts', '--no-audit', '--fund=false'], {
        cwd: stage, env: { ...process.env, ONNXRUNTIME_NODE_INSTALL: 'skip' },
      });
      await verifyInstalled(stage);
      await fs.rename(path.join(stage, 'node_modules'), modules);
    } finally { await fs.rm(stage, { recursive: true, force: true }); }
  } finally { await fs.rmdir(guard); }
}

try {
  const args = process.argv.slice(2);
  if (!(args.length === 1 || (args.length === 2 && args[0] === '--check-installed')))
    throw new Error('Usage: node server-patch/stage-runtime.mjs <server-source-directory> | --check-lock | --check-installed <server-source-directory>');
  await verifyGraph();
  if (args[0] === '--check-installed') await verifyInstalled(await fs.realpath(args[1]));
  else if (args[0] !== '--check-lock') await stage(await fs.realpath(args[0]));
  console.log('Verified stable server dependency graph and curated Transformers.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

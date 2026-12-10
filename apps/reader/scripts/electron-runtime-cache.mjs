import {createHash, randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {copyFile, mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';

async function readOptional(file) {
  try { return await readFile(file, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return null; }
}

async function digest(file) {
  const sha = createHash('sha256');
  for await (const chunk of createReadStream(file)) sha.update(chunk);
  return sha.digest('hex');
}

async function replaceAtomically(file, prepare) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    await prepare(temporary);
    await rename(temporary, file);
  } finally { await rm(temporary, {force:true}); }
}

function expectedHash(manifest, name) {
  for (const line of (manifest || '').split(/\r?\n/)) {
    const row = /^([0-9a-f]{64})\s+\*?([^\s]+)$/.exec(line.trim());
    if (row?.[2] === name) return row[1];
  }
}

// Package validators use a flat ZIP and SHASUMS256.txt. The Electron downloader
// may use nested directories, and the native preflight can produce just the ZIP.
export async function resolveRuntimeArchive({directory, name, pinnedSums, fetchSums, fetchArchive}) {
  await mkdir(directory, {recursive:true});
  const archive = path.join(directory, name);
  const manifest = path.join(directory, 'SHASUMS256.txt');
  const previous = await readOptional(manifest);
  let sums = pinnedSums || previous;
  if (!expectedHash(sums, name)) sums = await fetchSums();
  const expected = expectedHash(sums, name);
  if (!expected) throw new Error('Official Electron checksum missing: ' + name);
  async function verify(file) {
    if (await digest(file) !== expected) throw new Error('Cached Electron SHA256 mismatch: ' + name);
  }
  try {
    await verify(archive);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const downloaded = await fetchArchive();
    await replaceAtomically(archive, async temporary => {
      await copyFile(downloaded, temporary);
      await verify(temporary);
    });
  }
  if (sums !== previous) await replaceAtomically(manifest, temporary => writeFile(temporary, sums, {flag:'wx'}));
  return archive;
}

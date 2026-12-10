import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {resolveRuntimeArchive} from '../scripts/electron-runtime-cache.mjs';

for (const platform of ['linux','win32']) {
  test(platform + ' preflight archive supports staging, restaging and checksum recovery offline', async t => {
    const directory = await mkdtemp(path.join(tmpdir(), 'reader-electron-test-'));
    t.after(() => rm(directory, {recursive:true,force:true}));
    const name = 'electron-v1.2.3-' + platform + '-x64.zip';
    const archive = path.join(directory,name), manifest = path.join(directory,'SHASUMS256.txt');
    const sample = 'synthetic runtime', expected = createHash('sha256').update(sample).digest('hex');
    const pinnedSums = expected + ' *' + name + '\n';
    const offline = () => assert.fail('Unexpected download');
    const options = {directory,name,pinnedSums,fetchArchive:offline,fetchSums:offline};
    await writeFile(archive,sample);
    assert.equal(await resolveRuntimeArchive(options),archive);
    assert.equal(await readFile(manifest,'utf8'),pinnedSums);
    await writeFile(manifest,'incomplete');
    assert.equal(await resolveRuntimeArchive(options),archive);
    assert.equal(await readFile(manifest,'utf8'),pinnedSums);
    await writeFile(archive,'damaged');
    await assert.rejects(resolveRuntimeArchive(options), /SHA256 mismatch/);
    await rm(archive);
    const nested = path.join(directory,'downloader.zip');
    await writeFile(nested,sample);
    assert.equal(await resolveRuntimeArchive({...options,fetchArchive:async()=>nested}),archive);
    assert.equal(await readFile(archive,'utf8'),sample);
    await rm(archive);
    await writeFile(nested,'damaged');
    await assert.rejects(resolveRuntimeArchive({...options,fetchArchive:async()=>nested}), /SHA256 mismatch/);
    await assert.rejects(readFile(archive),{code:'ENOENT'});
  });
}

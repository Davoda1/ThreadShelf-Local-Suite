import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readLocalIconCatalogue, importLocalIconCatalogue} from '../src/desktop/local-icon-catalogue.cjs';

test('icon catalogue restore admits only the bytes identified by the shipped map', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'threadshelf-icons-'));
  t.after(() => rm(directory,{force:true,recursive:true}));
  const map = join(directory,'map.json');
  const catalogue = join(directory, 'viewer-icons-v1.json');
  const rows = [[1,[10,false,['svg',{},['text',{},'Sample']]]]];
  const json = JSON.stringify(rows);
  await writeFile(map, JSON.stringify({rowsSha256:createHash('sha256').update(json).digest('hex')}));
  assert.deepEqual(await readLocalIconCatalogue({directory,map}), []);
  await writeFile(catalogue,json);
  assert.deepEqual(await readLocalIconCatalogue({directory,map}),rows);
  await writeFile(catalogue, json.replace('Sample','Changed'));
  assert.deepEqual(await readLocalIconCatalogue({directory,map}), []);
});

test('failed imports preserve a good persisted local catalogue', async t => {
  const directory = await mkdtemp(join(tmpdir(),'threadshelf-icons-'));
  t.after(() => rm(directory,{force:true,recursive:true}));
  const map = join(directory,'map.json');
  const json = '[[7,[1,false,["svg",{}]]]]';
  await writeFile(map, JSON.stringify({rowsSha256:createHash('sha256').update(json).digest('hex')}));
  await writeFile(join(directory,'viewer-icons-v1.json'),json);
  const missing = join(directory,'missing');
  await assert.rejects(importLocalIconCatalogue(missing,{directory,python:missing,helper:missing,graph:missing,map}),
    /Choose index.html/);
  assert.deepEqual(await readLocalIconCatalogue({directory,map}),JSON.parse(json));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ApplicationService } from '../src/core/service.mjs';
import { localReadingKey } from '../src/core/manager-reading.mjs';
import { prepareLegacyUpsert } from './helpers/legacy-archive.mjs';

const uuid = number => '6ce21e42-9138-485a-beee-' + String(number).padStart(12, '0');
const collection = 'ChatGPT';
const turns = [
  { user: 'Shared question', turn_index: 0 },
  { ai: 'Shared answer', turn_index: 1, attachments: [{ name: 'example.txt', text: 'Example attachment' }] },
];

function item(number, overrides = {}) {
  return { provider: 'openai', collection, sourceFile: 'account-a.json', conversationKey: 'openai:' + uuid(number),
    title: 'Shared title', turns, raw: { id: uuid(number) }, ...overrides };
}

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'reader-server-identity-'));
  let snapshot = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let payload;
    if (url.pathname === '/api/collections') payload = { collections: [collection] };
    else if (url.pathname === '/api/files') {
      payload = { files: snapshot.map(({ turns, raw, sourceIdentity, ...summary }) => ({ ...summary, turnCount: turns.length })) };
    } else if (url.pathname === '/api/thread') {
      payload = snapshot.find(row => row.sourceFile === url.searchParams.get('sourceFile')
        && row.conversationKey === url.searchParams.get('conversationKey'));
    }
    res.writeHead(payload ? 200 : 404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload ?? { error: 'Missing fixture' }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const open = () => new ApplicationService({ dataDir: directory, storageOptions: { profile: 'zip6' } }).init();
  let service = await open();
  t.after(async () => {
    try { await service.shutdown(); } finally {
      await new Promise(resolve => server.close(resolve));
      await rm(directory, { recursive: true, force: true });
    }
  });
  return {
    url,
    get service() { return service; },
    async copy(items) {
      snapshot = items;
      const result = await service.handle('server.import', { serverUrl: url, collections: [collection] });
      assert.deepEqual(result.errors, []);
      return result;
    },
    async rows() { return (await service.handle('files', { mode: 'local', collection })).files; },
    async reopen() { await service.shutdown(); service = await open(); await service.ensureLocal(); },
  };
}

test('server copy updates UUIDs across provider and ZIP key changes, preserves older-only rows, and retries after cancellation', async t => {
  const f = await fixture(t);
  const older = [item(1, { provider: undefined, raw: undefined }), item(2), item(3)];
  await f.copy(older);
  const originals = await f.rows();
  const localId = n => originals.find(row => row.conversationKey === 'openai:' + uuid(n)).id;
  const current = [
    item(1, { title: 'Provider restored' }),
    item(2, { conversationKey: 'conversations-001.json::openai:' + uuid(2), title: 'Moved to ZIP' }),
    item(4, { sourceFile: 'account-b.json' }),
  ];
  const onProgress = f.service.onProgress;
  f.service.onProgress = event => {
    if (event.phase === 'copying' && event.current === 1) void f.service.handle('operation.cancel', { scope: 'operation' });
  };
  const partial = await f.copy(current);
  assert.equal(partial.cancelled, true);
  assert.ok(partial.processed < current.length);
  f.service.onProgress = onProgress;
  await f.copy(current);
  let rows = await f.rows();
  assert.equal(rows.length, 4);
  assert.equal(rows.find(row => row.title === 'Provider restored').id, localId(1));
  assert.equal(rows.find(row => row.title === 'Moved to ZIP').id, localId(2));
  assert.ok(rows.some(row => row.id === localId(3)));
  assert.ok(rows.some(row => row.conversationKey === 'openai:' + uuid(4)));
  const stable = rows.map(row => row.id).sort();
  const repeated = await f.copy(current);
  assert.equal(repeated.imported, 0);
  assert.equal(repeated.skipped, 3);
  await f.reopen();
  rows = await f.rows();
  assert.deepEqual(rows.map(row => row.id).sort(), stable);
  assert.deepEqual(f.service.store.thread({ id: localId(2) }).turns, turns);
});

test('a reused server key does not combine two distinct native UUIDs with the same content', async t => {
  const f = await fixture(t);
  const shared = { conversationKey: 'source-entry' };
  await f.copy([item(5, shared)]);
  await f.copy([item(6, shared)]);
  await f.copy([item(6, shared)]);
  const rows = await f.rows();
  assert.equal(rows.length, 2);
  const rawIds = rows.map(row => f.service.store.thread({ id: row.id }).raw.thread.raw.id);
  assert.deepEqual(rawIds.sort(), [uuid(5), uuid(6)]);
});

test('an opaque key can use the original Enhanced UUID even when the thread has no raw export', async t => {
  const f = await fixture(t);
  const hint = { originalConversationKey: 'openai:' + uuid(9) };
  const original = item(9, { conversationKey: 'old-member', sourceIdentity: hint, raw: undefined });
  const moved = item(9, { conversationKey: 'new-member', sourceIdentity: hint, raw: undefined, sourceFile: 'renamed.zip' });
  await f.copy([original]);
  const previousId = (await f.rows())[0].id;
  await f.copy([moved]);
  const rows = await f.rows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, previousId);
  assert.equal(rows[0].conversationKey, 'new-member');
  assert.equal(f.service.store.thread({ id: previousId }).sourceIdentity.originalConversationKey, hint.originalConversationKey);
});

test('an unclassified bare UUID requires matching server provenance to adopt the known peer provider', async t => {
  const f = await fixture(t);
  const bare = item(10, { provider: undefined, conversationKey: 'source-row' });
  await f.copy([bare]);
  // A different account source with the same opaque key and raw bare UUID
  // has supplied no evidence of the original record's provider.
  await f.copy([item(10, { sourceFile: 'account-b.json', conversationKey: 'source-row' })]);
  assert.equal((await f.rows()).length, 2);
  assert.equal((await f.service.handle('manager.dedup.preview', {})).count, 0);
  await f.copy([item(10, { conversationKey: 'source-row' })]);
  const rows = await f.rows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].provider, 'openai');
});

// Construct a pair of durable pre-repair records, including the identity R18
// put in its catalog. The helper bypasses current matching only during setup.
async function seedR18(f, document, indexedIdentity) {
  const sourceIdentity = { kind: 'threadshelf', serverUrl: f.url, collection,
    sourceFile: document.sourceFile, conversationKey: document.conversationKey };
  const thread = { ...document, sourceIdentity };
  const saved = { ...thread, provider: document.provider ?? 'unknown',
    raw: { serverUrl: f.url, thread, summary: { collection, sourceFile: document.sourceFile, conversationKey: document.conversationKey } } };
  const record = prepareLegacyUpsert(f.service.store, saved);
  record.nativeIdentity = indexedIdentity;
  return (await f.service.commitMutation(record)).summary.id;
}

test('a legacy server row with a raw-only UUID survives a changed ZIP member, and a local unknown record stays independent', async t => {
  const f = await fixture(t);
  await f.service.ensureLocal();
  const old = item(8, { conversationKey: '', sourceFile: 'old.zip' });
  const id = await seedR18(f, old, null);
  const localDocument = item(8, { provider: 'unknown', raw: {}, sourceFile: 'my-local-import.json' });
  const local = await f.service.commitMutation(prepareLegacyUpsert(f.service.store, localDocument));
  assert.equal((await f.rows()).length, 2);
  await f.reopen();

  const changed = item(8, { sourceFile: 'current.zip', conversationKey: 'member-1::openai:' + uuid(8), title: 'Updated' });
  await f.copy([changed]);
  const rows = await f.rows();
  assert.equal(rows.length, 2);
  assert.equal(rows.find(row => row.title === changed.title).id, id);
  assert.equal(rows.find(row => row.id === local.summary.id).provider, 'unknown');
});

for (const operation of ['copy', 'cleanup']) {
  test('previously duplicated server records retain reading anchors after ' + operation, async t => {
    const f = await fixture(t);
    await f.service.ensureLocal();
    const legacy = item(7, { provider: undefined, raw: undefined });
    const first = await seedR18(f, legacy, JSON.stringify(['unknown', legacy.conversationKey]));
    const second = await seedR18(f, item(7), JSON.stringify(['openai', uuid(7)]));
    for (const [id, turnIndex] of [[first, 0], [second, 1]]) {
      const ref = { mode: 'local', id, collection, conversationKey: legacy.conversationKey, sourceFile: legacy.sourceFile };
      const anchor = { turnIndex, offset: 0.25, role: turnIndex ? 'ai' : 'user', ref };
      await f.service.handle('reading.save', { key: localReadingKey(id), position: anchor, bookmark: anchor });
    }
    assert.equal((await f.rows()).length, 2);
    await f.reopen();
    if (operation === 'copy') await f.copy([item(7)]);
    else {
      const review = await f.service.handle('manager.dedup.preview', {});
      assert.equal(review.count, 1);
      await f.service.handle('manager.dedup.apply', { expectedRevision: review.revision, ids: review.entries.map(entry => entry.id) });
    }
    await f.reopen();
    const rows = await f.rows();
    assert.equal(rows.length, 1);
    assert.ok([first, second].includes(rows[0].id));
    const key = localReadingKey(rows[0].id);
    const reading = f.service.reading.snapshot();
    assert.deepEqual(Object.keys(reading.positions), [key]);
    assert.deepEqual(reading.bookmarks.map(entry => entry.turnIndex).sort(), [0, 1]);
    assert.ok(reading.bookmarks.every(entry => entry.key === key && entry.ref.id === rows[0].id));
    assert.deepEqual(f.service.store.thread({ id: rows[0].id }).turns, turns);
  });
}

test('an identical first copy persists the upgraded identity index without changing the conversation revision', async t => {
  const f = await fixture(t);
  const input = [item(11)];
  await f.copy(input);
  // An R18 profile opens with this newly added marker unset, including when
  // the row's original native index and content fingerprint were both right.
  f.service.store.db.exec('UPDATE conversations SET server_identity_checked=0');
  await f.service.checkpoint(true);
  await f.reopen();
  const revision = f.service.store.revision();
  const first = await f.copy(input);
  assert.equal(first.skipped, 1);
  assert.equal(f.service.store.revision(), revision);
  await f.reopen();
  const saved = f.service.store.db.prepare('SELECT server_identity_checked,native_identity FROM conversations').get();
  assert.equal(saved.server_identity_checked, 1);
  assert.deepEqual(JSON.parse(saved.native_identity), ['openai', uuid(11)]);
  assert.equal((await f.copy(input)).skipped, 1);
});

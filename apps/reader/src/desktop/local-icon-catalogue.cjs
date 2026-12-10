const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const run = promisify(execFile);
const filename = 'viewer-icons-v1.json';
const maxBytes = 8 * 1024 * 1024;

// Only catalogue bytes produced from the supported viewer are admitted to a renderer.
async function verifiedRows(bytes, map) {
  const { rowsSha256 } = JSON.parse(await fs.readFile(map, 'utf8'));
  if (!Buffer.isBuffer(bytes) || bytes.length > maxBytes ||
      createHash('sha256').update(bytes).digest('hex') !== rowsSha256) {
    throw new Error('The saved export icon catalogue could not be verified.');
  }
  return JSON.parse(bytes);
}

async function readLocalIconCatalogue({ directory, map }) {
  let handle;
  try {
    handle = await fs.open(path.join(directory, filename), 'r');
    const info = await handle.stat();
    if (!info.isFile() || info.size > maxBytes) return [];
    return await verifiedRows(await handle.readFile(), map);
  } catch {
    // A missing or obsolete catalogue can always be replaced from Settings.
    return [];
  } finally {
    await handle?.close();
  }
}

async function importLocalIconCatalogue(viewerPath, { directory, python, helper, graph, map }) {
  let bytes;
  try {
    const { stdout } = await run(python, ['-I', '-B', helper, viewerPath, '--graph', graph, '--map', map], {
      encoding:'buffer', timeout:60_000, maxBuffer:maxBytes, windowsHide:true,
    });
    bytes = stdout;
  } catch {
    throw new Error('Choose index.html from the supported OpenAI export.');
  }
  const rows = await verifiedRows(bytes, map);
  await fs.mkdir(directory, { recursive:true, mode:0o700 });
  const temp = path.join(directory, '.' + filename + '.' + randomUUID());
  try {
    await fs.writeFile(temp, bytes, { flag:'wx', mode:0o600 });
    await fs.rename(temp, path.join(directory, filename));
  } finally {
    await fs.rm(temp, { force:true });
  }
  return rows;
}

module.exports = { importLocalIconCatalogue, readLocalIconCatalogue };

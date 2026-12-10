#!/usr/bin/env node
// Packages the existing dist/ build. Run npm run build and npm test first.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { ZipReader, Uint8ArrayReader, Uint8ArrayWriter } from '@zip.js/zip.js';
import { downloadArtifact, initializeProxy } from '@electron/get';
import { resolveRuntimeArchive } from './electron-runtime-cache.mjs';
import { releaseFilename } from './release-filenames.mjs';
import { selectedElectronVersion, assertSelectedNode } from './runtime-policy.mjs';
import { writeVerifiedRuntimeExecutable, verifyRuntimeExecutable } from './runtime-executable.mjs';
import { walkPackageFiles, verifyNativeEntrypoint, assertNoLauncherScripts } from './package-layout.mjs';
import { TOOLCHAIN, ensureNpm, npmEnvironment, verifyStablePackages } from './npm-toolchain.mjs';
import { prepareTransformersPrivacy } from './transformers-privacy-patches.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(await fsp.readFile(path.join(root, 'package.json')));
assertSelectedNode();
const electronVersion = selectedElectronVersion(pkg);
const stem = `ThreadShelf-Local-Reader-${pkg.version}`;
const flags = new Set(process.argv.slice(2));
const value = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? path.resolve(process.argv[i + 1]) : fallback; };
const out = value('--out', path.join(root, 'release'));
const staging = path.join(root, '.packaging');
const runtimeCache = value('--runtime-cache', process.env.TSLR_RUNTIME_CACHE || path.join(staging, 'runtime-cache'));
const ttsAssets = value('--tts-assets', process.env.THREADSHELF_TTS_ASSETS || path.join(root, 'tts-assets'));
const all = flags.has('--all') || !['--source', '--linux', '--win32'].some(x => flags.has(x));
const targets = [...(all || flags.has('--linux') ? ['linux'] : []), ...(all || flags.has('--win32') ? ['win32'] : [])];
const hash = data => createHash('sha256').update(data).digest('hex');
const exists = p => fs.existsSync(p);
const run = (cmd, args, options = {}) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', ...options });
  if (r.error) throw r.error;
  if (r.status) throw new Error(`${cmd} exited ${r.status}`);
};
await fsp.mkdir(out, { recursive: true });
await fsp.mkdir(staging, { recursive: true });
const lock = await fsp.readFile(path.join(root, 'package-lock.json'));
verifyStablePackages(JSON.parse(lock));
const lockHash = hash(lock);
const dependencyFingerprint = `${lockHash}\n${TOOLCHAIN.id}\ntransformers-source-only-private-headers-v2`;

async function removeTransformersPrebuiltBundles(modules) {
  const transformers = path.join(modules, '@huggingface', 'transformers');
  const dist = path.join(transformers, 'dist');
  // Reader imports the version-checked upstream source entry. The unused
  // entry bundles are unnecessary for the source adapter used in the desktop app.
  const remove = async target => {
    if (!exists(target)) return;
    const stat = await fsp.lstat(target);
    if (stat.isDirectory() && !stat.isSymbolicLink()) {
      for (const name of await fsp.readdir(target)) await remove(path.join(target, name));
      await fsp.rmdir(target);
    } else await fsp.unlink(target);
  };
  await remove(dist);
  if (exists(dist)) throw new Error('Unused Transformers prebuilt distributions remain in dependency staging.');
  if (!exists(path.join(transformers, 'src', 'transformers.js'))) throw new Error('Required Transformers source entry is missing.');
  await prepareTransformersPrivacy(modules);
}

async function verifyBundledCodec() {
  // The source offer and notices travel with the executables in every release.
  // This is a release gate: do not emit a package that can only use ZIP.
  for (const relative of ['vendor/7zip/linux-x64/7zz', 'vendor/7zip/win32-x64/7za.exe',
    'vendor/7zip/7z2606-src.tar.xz', 'vendor/7zip/License.txt', 'vendor/7zip/copying.txt',
    'vendor/7zip/README.md', 'vendor/7zip/provenance.json']) {
    const full = path.join(root, relative);
    if (!exists(full) || !(await fsp.stat(full)).size) throw new Error(`Bundled 7-Zip release input missing: ${relative}`);
  }
  const linux = path.join(root, 'vendor/7zip/linux-x64/7zz');
  if (process.platform !== 'win32' && !((await fsp.stat(linux)).mode & 0o111)) throw new Error('Bundled Linux 7-Zip must be executable.');
}

async function copy(relative, destination) {
  const src = path.join(root, relative);
  if (exists(src)) await fsp.cp(src, path.join(destination, relative), { recursive: true, dereference: true });
}
function isManagedWorkFile(directory, name) {
  if (name === '.rsync-tmp') return true;
  if (!name.startsWith('.')) return false;
  let candidate = name.slice(1), match;
  // A managed copy of a managed copy may carry more than one temporary suffix.
  while ((match = /^(.+)\.[A-Za-z0-9]{6}$/.exec(candidate))) {
    candidate = match[1];
    if (exists(path.join(directory, candidate)) || ['electron', 'electron.exe'].includes(candidate)) return true;
  }
  return false;
}
async function walk(dir, prefix = '', ignoreWorkFiles = false, allowFileLinks = false, symlinks = {}) {
  return walkPackageFiles(dir, {
    prefix,
    ignoreEntry: ignoreWorkFiles ? isManagedWorkFile : undefined,
    dereferenceFileLinks: allowFileLinks,
    symlinks
  });
}
async function zipDirectory(source, destination, prefix, excluded = [], ignoreWorkFiles = false) {
  // Stream large model payloads and verify every archived entry before publishing.
  const manifest = path.join(staging, `.zip-input-${path.basename(destination)}.json`);
  const files = (await walk(source, '', ignoreWorkFiles)).filter(name => !excluded.includes(name));
  await fsp.writeFile(manifest, JSON.stringify({ source, destination, prefix, files }));
  try { run(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), [path.join(root, 'scripts/stream-release-archive.py'), '--manifest', manifest]); }
  finally { await fsp.rm(manifest, { force: true }); }
}
async function tarDirectory(source, destination, prefix, excluded = [], ignoreWorkFiles = false, symlinks = {}) {
  // Archive the explicit file snapshot. Omitting directory records avoids
  // false directory-mtime races on managed/overlay filesystems; file changes
  // remain hard errors from tar. Extractors create parent directories.
  const manifest = path.join(staging, `.tar-files-${prefix}`);
  await fsp.writeFile(manifest, (await walk(source, '', ignoreWorkFiles, false, symlinks)).filter(name => !excluded.includes(name)).map(name => `${prefix ? prefix + '/' : ''}${name}\0`).join(''));
  try { run('tar', ['--null', '--no-recursion', '-czf', destination, '-C', prefix ? path.dirname(source) : source, '--files-from', manifest]); }
  finally { await fsp.rm(manifest, { force: true }); }
}
async function extractZip(archive, destination) {
  const reader = new ZipReader(new Uint8ArrayReader(await fsp.readFile(archive)), { useWebWorkers: false });
  try {
    for (const entry of await reader.getEntries()) {
      // The upstream demo is never part of a branded application package.
      if (entry.filename === 'resources/default_app.asar') continue;
      const target = path.resolve(destination, entry.filename);
      if (!target.startsWith(path.resolve(destination) + path.sep)) throw new Error('Unsafe runtime archive path.');
      if (entry.directory) { await fsp.mkdir(target, { recursive: true }); continue; }
      await fsp.mkdir(path.dirname(target), { recursive: true });
      // Explicitly await complete bytes before writing. In particular, a
      // native executable must never be read while a stream adapter is still
      // flushing a large extracted ZIP entry.
      const bytes = await entry.getData(new Uint8ArrayWriter(), { checkSignature: true });
      if (bytes.length !== entry.uncompressedSize) throw new Error(`Incomplete Electron archive entry: ${entry.filename}`);
      await fsp.writeFile(target, bytes);
      if ((await fsp.stat(target)).size !== entry.uncompressedSize) throw new Error(`Incomplete runtime write: ${entry.filename}`);
      await fsp.chmod(target, entry.executable ? 0o755 : 0o644);
    }
  } finally { await reader.close(); }
}
async function removeManagedWorkFiles(directory) {
  for (const entry of await fsp.readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory() && isManagedWorkFile(directory, entry.name)) await fsp.rm(target, { recursive: true, force: true });
    else if (entry.isDirectory()) await removeManagedWorkFiles(target);
    else if (isManagedWorkFile(directory, entry.name)) await fsp.rm(target, { force: true });
  }
}
async function verifyCopiedTree(source, destination, excluded = [], allowFileLinks = false) {
  const files = (await walk(source, '', true, allowFileLinks)).filter(name => !excluded.includes(name));
  const intended = new Set(files);
  let bytes = 0, repaired = 0;
  for (const relative of files) {
    const input = path.join(source, relative), output = path.join(destination, relative);
    const data = await fsp.readFile(input), expectedHash = hash(data);
    bytes += data.length;
    const valid = async () => {
      try { const actual = await fsp.readFile(output); return actual.length === data.length && hash(actual) === expectedHash; }
      catch (error) { if (error.code === 'ENOENT') return false; throw error; }
    };
    if (!await valid()) {
      // Explicit complete-buffer writes avoid partial native copy operations
      // observed for large executable files on managed build filesystems.
      await fsp.mkdir(path.dirname(output), { recursive: true });
      const mode = (await fsp.stat(input)).mode & 0o777;
      const handle = await fsp.open(output, 'w', mode);
      try { await handle.writeFile(data); await handle.sync(); }
      finally { await handle.close(); }
      await fsp.chmod(output, mode);
      if (!await valid()) throw new Error(`Copied file integrity failed: ${relative}`);
      repaired++;
    }
  }
  await removeManagedWorkFiles(destination);
  const extras = (await walk(destination, '', true)).filter(name => !intended.has(name));
  if (extras.length) throw new Error(`Unexpected copied files: ${extras.join(', ')}`);
  console.log(`Verified ${files.length} copied runtime files by size and SHA256 (${repaired} complete-buffer writes).`);
  return { files: files.length, bytes };
}
async function getRuntime(platform) {
  const name = `electron-v${electronVersion}-${platform}-x64.zip`;
  // The integrity-pinned Electron npm archive includes the release's official
  // checksums, including when installation deliberately skips the binary.
  const official = JSON.parse(await fsp.readFile(new URL('../node_modules/electron/checksums.json', import.meta.url), 'utf8'));
  const pinnedSums = official[name] ? Object.entries(official).map(([file, sha]) => `${sha} *${file}\n`).join('') : null;
  const download = options => {
    if (process.env.HTTPS_PROXY || process.env.HTTP_PROXY) { process.env.ELECTRON_GET_USE_PROXY = '1'; initializeProxy(); }
    return downloadArtifact({version:electronVersion, cacheRoot:runtimeCache, ...options});
  };
  return resolveRuntimeArchive({
    directory: runtimeCache, name, pinnedSums,
    fetchSums: async () => fsp.readFile(await download({artifactName:'SHASUMS256.txt', isGeneric:true}), 'utf8'),
    fetchArchive: () => download({artifactName:'electron', platform, arch:'x64'}),
  });
}
async function prepareDependencies(platform) {
  const location = path.join(staging, `deps-${platform}-x64`);
  const marker = path.join(location, '.lock-hash');
  const valid = exists(marker) && (await fsp.readFile(marker, 'utf8')) === dependencyFingerprint;
  if (!valid) {
    await fsp.rm(location, { recursive: true, force: true });
    await fsp.mkdir(location, { recursive: true });
    await copy('package.json', location); await copy('package-lock.json', location);
    await copy('vendor/transformers/transformers-4.3.2-onnx-1.31.1.tgz', location);
    // CPU ONNX runtimes are already present in the npm package. CUDA is optional
    // and is deliberately not downloaded into this portable desktop release.
    const npm = await ensureNpm({ cacheRoot: process.env.TSL_NPM_CACHE || path.join(root, '.tooling', 'npm') });
    run(process.execPath, [npm.cli, 'ci', '--omit=dev', '--include=optional', '--ignore-scripts', `--os=${platform}`, '--cpu=x64', '--no-audit', '--no-fund'], { cwd: location, env: await npmEnvironment(npm) });
    const onnxRoot = path.join(location, 'node_modules/onnxruntime-node/bin/napi-v6');
    for (const os of await fsp.readdir(onnxRoot)) {
      if (os !== platform) await fsp.rm(path.join(onnxRoot, os), { recursive: true, force: true });
      else for (const arch of await fsp.readdir(path.join(onnxRoot, os))) if (arch !== 'x64') await fsp.rm(path.join(onnxRoot, os, arch), { recursive: true, force: true });
    }
    const sharpNative = path.join(location, `node_modules/@img/sharp-${platform}-x64/package.json`);
    if (!exists(sharpNative)) throw new Error(`Target sharp native package missing: ${sharpNative}`);
    await removeTransformersPrebuiltBundles(path.join(location, 'node_modules'));
    await fsp.writeFile(marker, dependencyFingerprint);
  }
  await removeTransformersPrebuiltBundles(path.join(location, 'node_modules'));
  return path.join(location, 'node_modules');
}
async function dependencyReport(modules) {
  const found = [];
  const visit = async directory => {
    for (const e of await fsp.readdir(directory, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      const p = path.join(directory, e.name);
      if (e.name.startsWith('@')) { await visit(p); continue; }
      if (exists(path.join(p, 'package.json'))) {
        const m = JSON.parse(await fsp.readFile(path.join(p, 'package.json')));
        found.push({ name: m.name, version: m.version, license: m.license || null, repository: m.repository || null });
      }
      if (exists(path.join(p, 'node_modules'))) await visit(path.join(p, 'node_modules'));
    }
  };
  await visit(modules);
  return found.sort((a, b) => a.name.localeCompare(b.name));
}
async function patchWindowsIcon(exe) {
  const { NtExecutable, NtExecutableResource, Resource, Data } = await import('resedit');
  const executable = NtExecutable.from(await fsp.readFile(exe));
  const resources = NtExecutableResource.from(executable);
  const icon = Data.IconFile.from(await fsp.readFile(path.join(root, 'build/icon.ico')));
  Resource.IconGroupEntry.replaceIconsForResource(resources.entries, 1, 1033, icon.icons.map(x => x.data));
  const info = Resource.VersionInfo.fromEntries(resources.entries)[0] || Resource.VersionInfo.createEmpty();
  info.setFileVersion(...pkg.version.split('.').map(Number), 0, 1033);
  info.setProductVersion(...pkg.version.split('.').map(Number), 0, 1033);
  info.setStringValues({ lang: 1033, codepage: 1200 }, { CompanyName: 'davoda1', FileDescription: pkg.productName, ProductName: pkg.productName, ProductVersion: pkg.version, FileVersion: pkg.version, OriginalFilename: 'ThreadShelf Local Reader.exe', InternalName: pkg.name, LegalCopyright: 'Application: Copyright (c) 2026 davoda1. Electron: Electron contributors; Copyright (c) 2013-2020 GitHub Inc. See LICENSE and THIRD-PARTY-NOTICES.md.' });
  info.outputToResourceEntries(resources.entries);
  resources.outputResource(executable);
  await fsp.writeFile(exe, Buffer.from(executable.generate()));
}
async function binary(platform) {
  const modules = await prepareDependencies(platform);
  const inventory = JSON.stringify(await dependencyReport(modules), null, 2) + '\n';
  const record = path.join(root, 'licenses', `PRODUCTION-DEPENDENCIES-${platform}-x64.json`);
  if (flags.has('--record-dependency-inventories')) { await fsp.writeFile(record, inventory); return; }
  if (await fsp.readFile(record, 'utf8') !== inventory) throw new Error(`Production dependency inventory differs: ${platform}`);
  const archive = await getRuntime(platform);
  if (flags.has('--prepare')) { console.log(`Prepared ${platform} runtime and locked dependencies.`); return; }
  await verifyBundledCodec();
  if (!exists(path.join(root, 'dist/index.html'))) throw new Error('Run npm run build first.');
  const name = `${stem}-${platform === 'win32' ? 'Windows-x64-Portable' : 'Linux-amd64'}`;
  const folder = path.join(staging, name);
  await fsp.rm(folder, { recursive: true, force: true }); await fsp.mkdir(folder, { recursive: true });
  // Both portable formats launch the real native executable at extraction root.
  const runtime = folder;
  await fsp.mkdir(runtime, { recursive: true });
  await extractZip(archive, runtime);
  await fsp.rm(path.join(runtime, 'resources/default_app.asar'), { force: true });
  const app = path.join(runtime, 'resources/app'); await fsp.mkdir(app, { recursive: true });
  // Core and desktop modules share Reader helpers and their relative imports.
  // Retain the directory so package staging includes that dependency closure.
  for (const p of ['package.json', 'tts', 'src/core', 'src/desktop', 'src/reader', 'dist', 'build', 'vendor/7zip', 'README.md', 'ARCHITECTURE.md', 'docs/Toolchain.md', 'docs/Code-Highlighting.md', 'docs/Activity.md', 'docs/Search.md', 'docs/Themes.md', 'docs/Holidays.md', 'docs/Storage.md', 'docs/Images-and-Cache.md', 'docs/DATABASE-MANAGER.md', 'docs/Deduplication.md', 'docs/HTML-Previews.md', 'docs/Packaging-Policy.md', 'docs/Rich-Rendering.md', 'docs/rich-parser-support.md', 'docs/grok-rendering-support.md', 'docs/rich-chart-support.md', 'server-support', 'LICENSE', 'THIRD-PARTY-NOTICES.md', 'licenses']) await copy(p, app);
  run(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), [path.join(root, 'scripts/stage-tts-assets.py'), '--assets', ttsAssets, '--platform', platform, '--destination', path.join(runtime, 'resources/tts-assets')]);
  await fsp.cp(modules, path.join(app, 'node_modules'), { recursive: true, dereference: true });
  await removeTransformersPrebuiltBundles(path.join(app, 'node_modules'));
  // Verify the complete native dependency tree before accepting the binary
  // staging, including dereferenced npm .bin links.
  await verifyCopiedTree(modules, path.join(app, 'node_modules'), [], true);
  await fsp.writeFile(path.join(app, 'licenses/DEPENDENCIES.json'), JSON.stringify(await dependencyReport(modules), null, 2));
  // The runtime keeps Electron's own LICENSE beside its executable. Give the
  // application license a distinct root name and resolve the portable README
  // to that file; the embedded app README keeps its ordinary LICENSE link.
  await fsp.copyFile(path.join(root, 'LICENSE'), path.join(folder, 'APPLICATION-LICENSE'));
  const portableReadme = (await fsp.readFile(path.join(root, 'README.md'), 'utf8'))
    .replaceAll('[LICENSE](LICENSE)', '[application LICENSE](APPLICATION-LICENSE)');
  await fsp.writeFile(path.join(folder, 'README.md'), portableReadme);
  for (const p of ['tts/README.md', 'ARCHITECTURE.md', 'docs/Toolchain.md', 'docs/Code-Highlighting.md', 'docs/Activity.md', 'docs/Search.md', 'docs/Themes.md', 'docs/Holidays.md', 'docs/Storage.md', 'docs/Images-and-Cache.md', 'docs/DATABASE-MANAGER.md', 'docs/Deduplication.md', 'docs/HTML-Previews.md', 'docs/Packaging-Policy.md', 'docs/Rich-Rendering.md', 'docs/rich-parser-support.md', 'docs/grok-rendering-support.md', 'docs/rich-chart-support.md', 'server-support', 'THIRD-PARTY-NOTICES.md', 'licenses']) await copy(p, folder);
  if (platform === 'win32') {
    const exe = path.join(runtime, 'ThreadShelf Local Reader.exe');
    await fsp.rename(path.join(runtime, 'electron.exe'), exe);
    await fsp.rm(path.join(runtime, 'electron.exe'), { force: true });
    await patchWindowsIcon(exe);
    if (exists(path.join(runtime, 'electron.exe'))) throw new Error('Redundant original Electron executable remains.');
    if ((await fsp.readdir(folder)).some(name => name.toLowerCase().endsWith('.cmd') || name === 'app')) throw new Error('Windows portable layout must not include an app folder or CMD launcher.');
    await assertNoLauncherScripts(folder);
    await fsp.rm(path.join(runtime, 'electron.exe'), { force: true });
    await zipDirectory(folder, path.join(out, releaseFilename(`${name}.zip`)), '', ['electron.exe', 'resources/default_app.asar'], true);
  } else {
    const executable = path.join(runtime, 'threadshelf-local-reader');
    const executableFingerprint = await writeVerifiedRuntimeExecutable(path.join(runtime, 'electron'), executable);
    await fsp.rm(path.join(runtime, 'electron'), { force: true });
    if (exists(path.join(runtime, 'electron'))) throw new Error('Redundant original Electron executable remains.');
    await assertNoLauncherScripts(runtime);
    await verifyRuntimeExecutable(executable, executableFingerprint);
    await tarDirectory(folder, path.join(out, releaseFilename(`${name}.tar.gz`)), '', ['electron', 'resources/default_app.asar'], true);
    await deb(runtime);
  }
  await fsp.rm(path.join(runtime, platform === 'win32' ? 'electron.exe' : 'electron'), { force: true });
  console.log(`Packaged ${name}`);
}
async function deb(runtime) {
  if (process.platform !== 'linux') throw new Error('The DEB package requires a Linux build host with dpkg-deb.');
  const dir = path.join(staging, 'deb'); await fsp.rm(dir, { recursive: true, force: true });
  for (const d of ['DEBIAN', 'opt', 'usr/bin', 'usr/share/applications', 'usr/share/icons/hicolor/256x256/apps']) await fsp.mkdir(path.join(dir, d), { recursive: true });
  await fsp.rm(path.join(runtime, 'electron'), { force: true });
  const installedApp = path.join(dir, 'opt/threadshelf-local-reader');
  // Copy the verified file inventory, excluding transient managed work files
  // before stat/copy so disappearing temporary names cannot break a release.
  for (const relative of await walk(runtime, '', true)) {
    if (['electron', 'threadshelf-local-reader', 'resources/default_app.asar'].includes(relative)) continue;
    const destination = path.join(installedApp, relative);
    await fsp.mkdir(path.dirname(destination), { recursive: true });
    await fsp.copyFile(path.join(runtime, relative), destination);
  }
  // Some managed filesystems can retain the source name after a rename.
  // Remove it again at the final package boundary, before the size snapshot.
  await fsp.rm(path.join(dir, 'opt/threadshelf-local-reader/electron'), { force: true });
  await fsp.rm(path.join(runtime, 'electron'), { force: true });
  const executable = path.join(installedApp, 'threadshelf-local-reader');
  const executableFingerprint = await writeVerifiedRuntimeExecutable(path.join(runtime, 'threadshelf-local-reader'), executable);
  await fsp.rm(path.join(installedApp, 'resources/default_app.asar'), { force: true });
  const verifiedCopy = await verifyCopiedTree(runtime, installedApp, ['electron', 'resources/default_app.asar']);
  const size = Math.ceil(verifiedCopy.bytes / 1024);
  await fsp.writeFile(path.join(dir, 'DEBIAN/control'), `Package: threadshelf-local-reader\nVersion: ${pkg.version}\nSection: utils\nPriority: optional\nArchitecture: amd64\nMaintainer: davoda1 <noreply@example.invalid>\nInstalled-Size: ${size}\nDepends: libc6 (>= 2.31), libstdc++6, libgcc-s1, libnss3, libnspr4, libgtk-3-0 | libgtk-3-0t64, libatk1.0-0 | libatk1.0-0t64, libatk-bridge2.0-0 | libatk-bridge2.0-0t64, libcups2 | libcups2t64, libdrm2, libxkbcommon0, libxcomposite1, libxdamage1, libxfixes3, libxrandr2, libgbm1, libasound2 | libasound2t64, libatspi2.0-0 | libatspi2.0-0t64, libx11-6, libxcb1, libxext6\nHomepage: ${pkg.homepage}\nDescription: Standalone AI export archive and ThreadShelf desktop reader\n Import, organize, search and read AI conversations locally, or connect\n independently to a ThreadShelf server. Includes its own Electron runtime.\n`);
  // Remove a stale entry retained by a managed staging filesystem before compiling the native entry point.
  await fsp.rm(path.join(dir, 'usr/bin/threadshelf-local-reader'), { force: true });
  const entrypoint = path.join(dir, 'usr/bin/threadshelf-local-reader');
  // Keep Electron beside its resources, with a real static ELF command in /usr/bin.
  run(process.env.CC || 'cc', ['-static', '-Os', '-s', '-Wl,-z,relro,-z,now',
    '-DTHREADSHELF_EXECUTABLE="/opt/threadshelf-local-reader/threadshelf-local-reader"',
    path.join(root, 'scripts/native-entry.c'), '-o', entrypoint]);
  await fsp.chmod(entrypoint, 0o755);
  await fsp.writeFile(path.join(dir, 'usr/share/applications/threadshelf-local-reader.desktop'), '[Desktop Entry]\nType=Application\nName=ThreadShelf Local Reader\nComment=Read and search AI conversations\nExec=/usr/bin/threadshelf-local-reader\nIcon=threadshelf-local-reader\nTerminal=false\nCategories=Utility;Office;\nStartupWMClass=threadshelf-local-reader\n');
  await fsp.copyFile(path.join(root, 'build/icons/256x256.png'), path.join(dir, 'usr/share/icons/hicolor/256x256/apps/threadshelf-local-reader.png'));
  await fsp.rm(path.join(installedApp, 'electron'), { force: true });
  if (exists(path.join(installedApp, 'electron'))) throw new Error('Redundant original Electron executable in DEB staging.');
  await removeManagedWorkFiles(dir);
  await assertNoLauncherScripts(path.join(dir, 'usr/bin'), installedApp);
  await verifyNativeEntrypoint(path.join(dir, 'usr/bin/threadshelf-local-reader'));
  // Set the sandbox mode in the same native build shell and validate its
  // archived header before accepting the package. Paths are positional arguments.
  run('bash', [path.join(root, 'scripts/build-deb.sh'), dir, path.join(out, releaseFilename(`threadshelf-local-reader_${pkg.version}_amd64.deb`))]);
  await verifyRuntimeExecutable(executable, executableFingerprint);
}
async function source() {
  await verifyBundledCodec();
  const name = `${stem}-Source`, folder = path.join(staging, name);
  await fsp.rm(folder, { recursive: true, force: true }); await fsp.mkdir(folder, { recursive: true });
  // Explicit allow-list excludes all exports, user state, caches and binaries.
  for (const p of ['package.json', 'package-lock.json', 'index.html', 'tts', 'src', 'public', 'build', 'vendor', 'scripts', 'tests', 'docs', 'server-support', 'README.md', 'ARCHITECTURE.md', 'CHANGELOG.md', 'LICENSE', 'THIRD-PARTY-NOTICES.md', 'licenses']) await copy(p, folder);
  await removeManagedWorkFiles(folder);
  await zipDirectory(folder, path.join(out, releaseFilename(`${name}.zip`)), name, [], true);
  await tarDirectory(folder, path.join(out, releaseFilename(`${name}.tar.gz`)), name, [], true);
  console.log(`Packaged ${name}`);
}
for (const platform of targets) await binary(platform);
if (!flags.has('--prepare') && !flags.has('--record-dependency-inventories') && (all || flags.has('--source'))) await source();
// Preview, verification and checksums are finalized after release validation.

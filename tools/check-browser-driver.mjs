#!/usr/bin/env node
// Load the exact test driver and optionally exercise a verified Electron executable.
// Copyright (c) 2026 davoda1. MIT; see ../LICENSE.
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {testModuleSpecifier} from '../apps/reader/tests/esm-module-specifier.mjs';

const nativePath = process.env.THREADSHELF_PLAYWRIGHT_MODULE || fileURLToPath(
  new URL('./mermaid-bundle/node_modules/playwright-core/index.mjs', import.meta.url));
const driver = await import(testModuleSpecifier(nativePath));
assert.equal(typeof driver._electron?.launch, 'function', 'Electron test driver did not load');
assert.equal(typeof driver.chromium?.launch, 'function', 'Chromium test driver did not load');
console.log(`Native browser-driver ESM import passed on ${process.platform}.`);

const [executable] = process.argv.slice(2);
if (executable) {
  const pkg = JSON.parse(await readFile(new URL('../apps/reader/package.json', import.meta.url), 'utf8'));
  const root = await mkdtemp(path.join(tmpdir(), 'threadshelf-native-preflight-'));
  let application;
  try {
    const profile = path.join(root, 'profile');
    await mkdir(profile);
    await writeFile(path.join(root, 'view.html'), '<!doctype html><title>ThreadShelf native startup</title><main>Native window ready</main>');
    const main = path.join(root, 'main.cjs');
    await writeFile(main, `
      const {app, BrowserWindow} = require('electron');
      app.setPath('userData', ${JSON.stringify(profile)});
      app.whenReady().then(async () => {
        const window = new BrowserWindow({webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
        await window.loadFile(${JSON.stringify(path.join(root, 'view.html'))});
      });
    `);
    const env = {...process.env};
    delete env.ELECTRON_RUN_AS_NODE;
    application = await driver._electron.launch({executablePath:executable, args:[main], env, chromiumSandbox:true, timeout:30000});
    const page = await application.firstWindow({timeout:30000});
    await page.getByText('Native window ready', {exact:true}).waitFor({timeout:15000});
    assert.equal(await page.evaluate(() => typeof require), 'undefined');
    const actual = await application.evaluate(({BrowserWindow}) => {
      const preferences = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
      return {electron:process.versions.electron, sandbox:preferences.sandbox, contextIsolation:preferences.contextIsolation};
    });
    assert.deepEqual(actual, {electron:pkg.devDependencies.electron, sandbox:true, contextIsolation:true});
    console.log(`Electron ${actual.electron} opened a sandboxed native window on ${process.platform}.`);
  } finally {
    try { await application?.close(); } finally { await rm(root,{force:true,recursive:true,maxRetries:5,retryDelay:200}); }
  }
}

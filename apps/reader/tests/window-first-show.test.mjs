import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { setImmediate as nextTurn } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const entry = require.resolve('../src/desktop/main.cjs');

// Drive the actual BrowserWindow setup with independently controlled paint and
// main-frame load events. These need not arrive together on a hidden Wayland window.
async function launch(t, { ozone, session, saved, waylandDisplay }) {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'reader-window-'));
  t.after(() => fs.rm(profile, { recursive: true, force: true }));
  await fs.writeFile(path.join(profile, 'window.json'), JSON.stringify(saved));
  const env = { ...process.env, THREADSHELF_READER_TEST_DATA:profile, XDG_SESSION_TYPE:session };
  delete env.DISPLAY;
  delete env.WAYLAND_DISPLAY;
  delete env.WAYLAND_SOCKET;
  if (waylandDisplay) env.WAYLAND_DISPLAY = waylandDisplay;
  delete env.THREADSHELF_READER_SMOKE;
  t.mock.property(process, 'env', env);
  const started = Promise.withResolvers(), loaded = Promise.withResolvers();
  const calls = [];
  class Window extends EventEmitter {
    webContents = Object.assign(new EventEmitter(), {setWindowOpenHandler() {}});
    constructor(options) {
      super();
      assert.equal(options.show, false);
      this.options = options;
    }
    loadURL() { started.resolve(this); return loaded.promise; }
    isDestroyed() { return this.destroyed === true; }
    getNormalBounds() { return {width:900, height:650, x:0, y:0}; }
    isMaximized() { return this.options.maximized; }
    isFullScreen() { return this.options.fullscreen; }
    maximize() { calls.push('maximize'); }
    setFullScreen(value) { assert.equal(value, true); calls.push('fullscreen'); }
    show() { calls.push('show'); }
  }
  const app = Object.assign(new EventEmitter(), {
    whenReady: () => Promise.resolve(), setName() {}, setPath() {},
    requestSingleInstanceLock: () => true,
    commandLine: {getSwitchValue: key => key === 'ozone-platform' ? ozone : ''},
    exit: code => started.reject(new Error('Unexpected startup exit '+code)),
  });
  const ipcMain = Object.assign(new EventEmitter(), {handle() {}});
  const display = {workArea:{x:0,y:0,width:1200,height:800}};
  const electron = {app, BrowserWindow:Window, ipcMain, screen:{
    getAllDisplays:() => [display], getPrimaryDisplay:() => display,
  }, Menu:{setApplicationMenu(){}}, session:{defaultSession:{setPermissionRequestHandler(){}}}, nativeTheme:{}};
  const original = Module._load;
  t.mock.method(Module, '_load', function (name, parent, ...args) {
    if (name === 'electron') return electron;
    if (parent?.filename === entry && name === 'node:worker_threads') return {Worker:EventEmitter};
    if (parent?.filename === entry && name === '../../tts/index.cjs') return {createTtsService:() => ({})};
    return original.call(this, name, parent, ...args);
  });
  delete require.cache[entry];
  t.after(() => { delete require.cache[entry]; });
  require(entry);
  const win = await started.promise;
  return {win, calls, finish: async () => { loaded.resolve(); await nextTurn(); }};
}

const cases = [
  {label:'explicit Wayland maps the first window after load alone', ozone:'wayland', session:'x11', saved:{maximized:true, fullscreen:true}, afterLoad:['maximize','fullscreen','show']},
  {label:'a standalone Wayland socket maps the loaded window when display selection is automatic', ozone:'', session:'', waylandDisplay:'wayland-qa', saved:{}, afterLoad:['show']},
  {label:'automatic Wayland restores fullscreen once when paint arrives first', ozone:'auto', session:'wayland', saved:{fullscreen:true}, paintFirst:true, afterLoad:['fullscreen','show']},
  {label:'explicit X11 in a Wayland session waits for its first paint', ozone:'x11', session:'wayland', saved:{maximized:true}, afterLoad:[], afterPaint:['maximize','show']},
  {label:'a closing Wayland window stays closed when load and paint later complete', ozone:'wayland', session:'wayland', saved:{}, closeFirst:true, afterLoad:[]},
  {label:'a destroyed Wayland window stays hidden when load and paint later complete', ozone:'wayland', session:'wayland', saved:{}, destroyFirst:true, afterLoad:[]},
];

for (const scenario of cases) {
  test(scenario.label, {skip:process.platform !== 'linux', timeout:10000}, async t => {
    const {win,calls,finish} = await launch(t,scenario);
    assert.deepEqual(calls, []);
    if (scenario.paintFirst) {
      win.emit('ready-to-show');
      assert.deepEqual(calls, scenario.afterLoad);
    }
    if (scenario.closeFirst) win.emit('close');
    if (scenario.destroyFirst) win.destroyed = true;
    await finish();
    assert.deepEqual(calls, scenario.afterLoad);
    win.emit('ready-to-show');
    win.emit('ready-to-show');
    assert.deepEqual(calls, scenario.afterPaint || scenario.afterLoad);
  });
}

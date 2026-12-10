// Exercise shipped, unchanged binaries through their sandboxed preload APIs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {_electron} from './mermaid-bundle/node_modules/playwright-core/index.mjs';
import bounded from '../apps/analytics/test/native-bounded.cjs';

const [mode, layoutPath, out] = process.argv.slice(2);
assert.ok(['pair','wayland'].includes(mode));
const layout = JSON.parse(await fs.readFile(layoutPath));
const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'threadshelf-native-pair-'));
const questions = ['How does the amber prism work?', 'Where is the copper ledger?'];
const answers = ['Exact synthetic answer for the prism.', 'Exact synthetic answer for the ledger.'];
const errors = [], results = [];
let session, disposableWindowsProfile;
async function close() {
  if (session) await session.close();
  session = null;
}
// Renderer animation frames can be suspended while a compositor waits for its
// first surface. The probe must observe the real ready state independently.
function workspaceReady(product) {
  if (product === 'reader') return typeof window.desktop?.invoke === 'function' && !!document.querySelector('.shell');
  if (product === 'analytics') return typeof window.analytics?.bootstrap === 'function' && !!document.querySelector('.shell');
  return typeof window.alternative?.getInfo === 'function' && document.querySelector('#app')?.dataset.ready === 'true';
}
function compositorSurfaces() {
  const tree = JSON.parse(execFileSync('swaymsg',['--raw','--type','get_tree'],{encoding:'utf8',timeout:5000}));
  const surfaces = [];
  function collect(node) {
    if (node.pid) surfaces.push({pid:node.pid,shell:node.shell,visible:node.visible,width:node.rect?.width,height:node.rect?.height});
    for (const child of [...(node.nodes || []), ...(node.floating_nodes || [])]) collect(child);
  }
  collect(tree);
  return surfaces;
}
async function startupState(page) {
  const native = await session.evaluate(({app,BrowserWindow}) => ({pid:process.pid,ozone:app.commandLine.getSwitchValue('ozone-platform'),
    windows:BrowserWindow.getAllWindows().map(w=>({id:w.id,visible:w.isVisible(),loading:w.webContents.isLoadingMainFrame(),
      crashed:w.webContents.isCrashed(),width:w.getBounds().width,height:w.getBounds().height}))}));
  const renderer = await page.evaluate(() => ({protocol:location.protocol,document:location.pathname.split('/').slice(-2).join('/'),
    readyState:document.readyState,visibility:document.visibilityState,hasShell:!!document.querySelector('.shell'),
    appReady:document.getElementById('app')?.dataset.ready,boot:document.documentElement.dataset.boot,
    readerBridge:typeof window.desktop?.invoke,analyticsBridge:typeof window.analytics?.bootstrap,
    alternativeBridge:typeof window.alternative?.getInfo}));
  return {native,renderer,...(mode==='wayland'?{surfaces:compositorSurfaces()}:{}),pageErrors:errors.length};
}
async function start(key, state) {
  const product = key === 'baseline' ? 'analytics' : key;
  const env = {...process.env, APPDATA:state, XDG_CONFIG_HOME:state, XDG_CACHE_HOME:path.join(state,'cache'),
    THREADSHELF_READER_TEST_DATA:path.join(state,'reader-data'), ANALYTICS_TEST_MODE:'1', ANALYTICS_TEST_DATA_DIR:path.join(state,'owned')};
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  if (mode === 'wayland') {
    assert.ok(env.WAYLAND_DISPLAY && env.SWAYSOCK);
    delete env.DISPLAY;
  }
  console.log(`[${mode}/${product}] launching ${key}`);
  session = await _electron.launch({executablePath:layout.executables[key], args:['--disable-gpu'], chromiumSandbox:true, env, cwd:state, timeout:45000});
  const page = await session.firstWindow({timeout:45000});
  const handle = await session.browserWindow(page);
  const windowId = await handle.evaluate(win => win.id);
  await handle.dispose();
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(45000);
  try {
    if(mode==='wayland') {
      const firstState = await startupState(page).catch(failure => ({diagnosticError:failure.message}));
      console.log(`[${mode}/${product}] first window ${windowId} ` + JSON.stringify(firstState));
    }
    await page.waitForFunction(workspaceReady,product,{polling:100,timeout:45000});
  } catch (error) {
    const state = await startupState(page).catch(failure => ({diagnosticError:failure.message}));
    throw new Error(`[${mode}/${product}] first workspace did not become ready: ` + JSON.stringify(state), {cause:error});
  }
  const identity = await session.evaluate(({app,BrowserWindow},id) => {
    const prefs = BrowserWindow.fromId(id).webContents.getLastWebPreferences();
    return {packaged:app.isPackaged, version:app.getVersion(), sandbox:prefs.sandbox, isolate:prefs.contextIsolation,
      node:prefs.nodeIntegration, security:prefs.webSecurity, exe:process.execPath, root:app.getAppPath(), argv:process.argv,pid:process.pid};
  },windowId);
  assert.equal(identity.packaged, true);
  assert.equal(identity.version, key === 'baseline' ? '1.4.7' : layout.version);
  assert.deepEqual([identity.sandbox,identity.isolate,identity.node,identity.security],[true,true,false,true]);
  assert.ok(identity.argv.every(a => !/^--(?:no-sandbox|disable-web-security|disable-setuid-sandbox)(?:=|$)/.test(a)));
  assert.equal(await fs.realpath(identity.exe), await fs.realpath(layout.runtimeExecutables[key]));
  assert.equal(await fs.realpath(identity.root), await fs.realpath(path.join(path.dirname(layout.runtimeExecutables[key]),'resources','app')));
  assert.equal(await page.evaluate(() => typeof require),'undefined');
  if (mode === 'wayland') {
    const deadline = Date.now()+20000;
    for (;;) {
      const surfaces = compositorSurfaces();
      if(surfaces.some(s=>s.pid===identity.pid && s.shell==='xdg_shell' && s.visible===true && s.width>0 && s.height>0)) break;
      if(Date.now()>=deadline) throw new Error(`[${mode}/${product}] first native xdg-shell surface did not map: ` + JSON.stringify(await startupState(page)));
      await new Promise(resolve => setTimeout(resolve,100));
    }
    console.log(`[${mode}/${product}] verified first native xdg-shell surface`);
  }
  return page;
}
async function snapshot(dir) {
  const hash = createHash('sha256');
  async function visit(root) {
    for (const entry of (await fs.readdir(root,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))) {
      const file = path.join(root,entry.name);
      hash.update(JSON.stringify(path.relative(dir,file)));
      if (entry.isDirectory()) await visit(file);
      else if (entry.isSymbolicLink()) hash.update(await fs.readlink(file));
      else hash.update(createHash('sha256').update(await fs.readFile(file)).digest());
    }
  }
  await visit(dir);
  return hash.digest('hex');
}
const invoke = (page,op,args={}) => page.evaluate(([op,args])=>window.desktop.invoke(op,args),[op,args]);
async function choose(method,file) {
  await session.evaluate(({dialog},[method,file])=>{
    const original=dialog[method];
    dialog[method]=async()=>{
      dialog[method]=original;
      return method === 'showOpenDialog' ? {canceled:false,filePaths:[file]} : {canceled:false,filePath:file};
    };
  },[method,file]);
}
async function add(page,state,index) {
  const file=path.join(state,'input-'+index+'.json');
  await fs.writeFile(file,JSON.stringify({id:'release-synthetic-'+index,title:'Release fixture '+index,
    messages:[{role:'user',content:questions[index]},{role:'assistant',content:answers[index]}]}));
  await choose('showOpenDialog',file);
  await invoke(page,'import.pick',{kind:'files'});
  assert.equal((await invoke(page,'import.paths',{paths:[file],collection:'Release collection'})).imported,1);
}
async function inspectAnalytics(key,state,count,operation) {
  const reader=path.join(state,'reader-data');
  const offline=operation==='offline';
  const watched=offline ? reader+'-offline' : reader;
  const before=await snapshot(watched);
  const page=await start(key,state);
  const ready=()=>page.waitForFunction(async()=>{
    const b=await window.analytics.bootstrap();
    return b.boot?.phase==='ready' && !b.discoveryBusy && !b.registrationBusy && !b.job?.running;
  });
  await ready();
  let boot=await bounded.readNativeBootstrap(page);
  if (!boot.sources.length) {
    assert.equal(operation,'register');
    await choose('showOpenDialog',reader);
    await page.evaluate(()=>window.analytics.chooseSource('reader'));
  } else if (operation==='refresh' || offline) {
    assert.equal(boot.sources.length,1);
    await page.evaluate(([op,id])=>window.analytics[op](id),[offline?'rebuild':'refresh',boot.sources[0].id]);
  }
  await ready();
  const result=await bounded.smallCapture(page,{conversations:count,records:count*2});
  assert.deepEqual(result.evidence.map(e=>e.text).sort(),[...questions.slice(0,count),...answers.slice(0,count)].sort());
  boot=await bounded.readNativeBootstrap(page);
  assert.equal(boot.sources.length,1);
  assert.equal(boot.sources[0].kind,'reader');
  if (offline) assert.equal(boot.job.ownedCaptureOnly,true);
  await close();
  assert.equal(await snapshot(watched),before,'Analytics changed Reader profile bytes');
  return result.identities;
}
async function exercise(codec) {
  const state=path.join(temp,codec), reader=path.join(state,'reader-data'), backup=path.join(state,'independent.zip');
  await fs.mkdir(state);
  let page=await start('reader',state);
  if(codec==='zip6') assert.equal((await invoke(page,'storage.convert',{profile:codec})).ok,true);
  await add(page,state,0);
  await choose('showSaveDialog',backup);
  await invoke(page,'manager.backup');
  assert.ok((await fs.stat(backup)).size>0);
  await close();
  const pointer=JSON.parse(await fs.readFile(path.join(reader,'local-storage-v2','current.json'))).value;
  assert.equal(pointer.profile,codec);
  assert.equal(pointer.version,2);
  const old=codec==='7z';
  const original=await inspectAnalytics(old?'baseline':'analytics',state,1,'register');
  assert.deepEqual(await inspectAnalytics('analytics',state,1,'reopen'),original);
  page=await start('reader',state);
  await add(page,state,1);
  const status=await invoke(page,'manager.status');
  const source=status.collections.find(c=>c.name==='Release collection');
  const files=await invoke(page,'files',{mode:'local'});
  assert.equal(files.total,2);
  await invoke(page,'manager.mutate',{operation:'copy',ids:[files.files[0].id],targetName:'Merge fixture',expectedRevision:status.revision});
  const next=await invoke(page,'manager.status');
  const copy=next.collections.find(c=>c.name==='Merge fixture');
  await invoke(page,'manager.mutate',{operation:'merge',collectionIds:[copy.id],targetId:source.id,expectedRevision:next.revision});
  await invoke(page,'manager.maintenance',{operation:'cleanup'});
  assert.equal((await invoke(page,'files',{mode:'local'})).total,2);
  await close();
  const updated=await inspectAnalytics('analytics',state,2,'refresh');
  await fs.rename(reader,reader+'-offline');
  assert.deepEqual(await inspectAnalytics('analytics',state,2,'offline'),updated);
  await fs.rename(reader+'-offline',reader);
  page=await start('reader',state);
  await choose('showOpenDialog',backup);
  await invoke(page,'manager.restore.pick');
  await invoke(page,'manager.restore',{path:backup});
  assert.equal((await invoke(page,'files',{mode:'local'})).total,1);
  await close();
  assert.deepEqual(await inspectAnalytics('analytics',state,1,'refresh'),original);
  results.push({codec,priorCaptureVersion:old?'1.4.7':layout.version,exactEvidence:true,counts:[1,2,1],readerBytesUnchanged:true,mergeCleanup:true,offlineReindex:true,restored:true});
}
try {
  if (process.platform==='win32') {
    const fallback=path.join(process.env.APPDATA,'ThreadShelf Local Analytics');
    assert.equal(await fs.lstat(fallback).then(()=>true,e=>{if(e.code==='ENOENT') return false; throw e;}),false);
    if(process.env.GITHUB_ACTIONS==='true') disposableWindowsProfile=fallback;
  }
  if(mode==='pair') {
    for(const codec of ['7z','zip6']) await exercise(codec);
  } else {
    for(const product of ['reader','alternative','analytics']) {
      const state=path.join(temp,product);
      await fs.mkdir(state);
      await start(product,state);
      await close();
      results.push({product,mappedFirstWindow:true,shell:'xdg_shell',display:'Wayland'});
    }
  }
  assert.deepEqual(errors,[]);
  await fs.writeFile(out,JSON.stringify(results)+'\n');
} finally {
  await close();
  await fs.rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});
  if(disposableWindowsProfile) await fs.rm(disposableWindowsProfile,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}

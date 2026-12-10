import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {setImmediate as tick} from 'node:timers/promises';
import vm from 'node:vm';

const entry=new URL('../src/desktop/main.cjs',import.meta.url);
const main=await readFile(entry,'utf8');
const require=createRequire(entry);

async function launch({ozone='',platform='linux',env={}}){
  const events=[],errors=[],started=Promise.withResolvers(),loaded=Promise.withResolvers();
  class Window extends EventEmitter{
    webContents=Object.assign(new EventEmitter(),{setWindowOpenHandler(){}});
    constructor(options){super();assert.equal(options.show,false);}
    loadURL(url){assert.equal(url,'analytics://app/index.html');started.resolve(this);return loaded.promise;}
    isDestroyed(){return Boolean(this.destroyed);}
    destroy(){this.destroyed=true;}
    getNormalBounds(){return {};}
    show(){events.push('show');}
  }
  const app=Object.assign(new EventEmitter(),{
    whenReady:async()=>{},setName(){},setPath(){},getPath:()=>'/unused',getAppPath:()=>'/unused',
    requestSingleInstanceLock:()=>true,commandLine:{getSwitchValue:key=>key==='ozone-platform'?ozone:''},quit(){},
  });
  const electron={
    app,BrowserWindow:Window,protocol:{registerSchemesAsPrivileged(){},handle(){}},
    nativeTheme:{},screen:{getPrimaryDisplay:()=>({workArea:{width:900,height:700}})},
    Menu:{setApplicationMenu(){}},ipcMain:{handle(){}},dialog:{showErrorBox:(_,message)=>{errors.push(message);started.reject(new Error(message));}},
    session:{defaultSession:{setPermissionRequestHandler(){},setPermissionCheckHandler(){},webRequest:{onBeforeRequest(){}}}},
  };
  const boot={state:{},ready:async()=>{},close(){},markShellVisible:()=>events.push('visible')};
  vm.runInNewContext(main,{
    require(name){
      if(name==='electron')return electron;
      if(name==='./boot-lifecycle.cjs')return {createBootLifecycle:()=>boot};
      return require(name);
    },
    process:{platform,env},__dirname:'/unused',setInterval:()=>({unref(){}}),clearInterval(){},
  });
  return {win:await started.promise,events,errors,loaded};
}

for(const scenario of [
  {name:'explicit Wayland',ozone:'wayland',env:{XDG_SESSION_TYPE:'x11'},fallback:true},
  {name:'automatic Wayland session',ozone:'auto',env:{DISPLAY:':0',XDG_SESSION_TYPE:'wayland'},fallback:true},
  {name:'standalone Wayland display',env:{WAYLAND_DISPLAY:'wayland-test'},fallback:true},
  {name:'standalone Wayland socket',env:{WAYLAND_SOCKET:'4'},fallback:true},
  {name:'explicit X11 on a Wayland session',ozone:'x11',env:{XDG_SESSION_TYPE:'wayland'}},
  {name:'X11 with a secondary Wayland socket',env:{DISPLAY:':0',WAYLAND_DISPLAY:'wayland-test'}},
  {name:'a non-Linux desktop',platform:'win32',ozone:'wayland'},
]){
  test('Analytics first-window mapping on '+scenario.name,async()=>{
    const {win,events,errors,loaded}=await launch(scenario);
    assert.deepEqual(events,[]);
    loaded.resolve();await tick();
    assert.deepEqual(events,scenario.fallback?['show']:[]);
    win.emit('ready-to-show');win.emit('ready-to-show');
    assert.deepEqual(events,['show']);
    win.emit('show');win.emit('show');
    assert.deepEqual(events,['show','visible']);assert.deepEqual(errors,[]);
  });
}

test('first paint before Wayland load requests one show and one boot notification',async()=>{
  const {win,events,loaded}=await launch({ozone:'wayland'});
  win.emit('ready-to-show');win.emit('show');loaded.resolve();await tick();
  assert.deepEqual(events,['show','visible']);
});

for(const closeMode of ['close','destroy']){
  test('an early '+closeMode+' keeps the shell hidden after a successful load',async()=>{
    const {win,events,errors,loaded}=await launch({ozone:'wayland'});
    if(closeMode==='close')win.emit('close',{preventDefault(){}});else win.destroy();
    loaded.resolve();await tick();win.emit('ready-to-show');win.emit('show');
    assert.deepEqual(events,[]);assert.deepEqual(errors,[]);
  });
}

test('an aborted load while closing avoids a startup error dialog',async()=>{
  const {win,events,errors,loaded}=await launch({ozone:'wayland'});
  win.emit('close',{preventDefault(){}});
  loaded.reject(Object.assign(new Error('Closed'),{code:'ERR_ABORTED'}));await tick();
  assert.deepEqual(events,[]);assert.deepEqual(errors,[]);
});

test('a failed load before first paint surfaces the startup error and keeps the shell hidden',async()=>{
  const {events,errors,loaded}=await launch({ozone:'wayland'});
  loaded.reject(new Error('Loading failed'));await tick();
  assert.deepEqual(events,[]);assert.deepEqual(errors,['Loading failed']);
});

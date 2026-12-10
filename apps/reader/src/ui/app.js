import './style.css';
import './deduplication.css';
import { deduplicationText } from './i18n-deduplication.js';
import './focus-visibility.js';
import './focus-visibility.css';
import { TtsController } from './tts.js';
import { installLocalIconCatalogue } from '../reader/official-icons.js';
import { ReaderView } from '../reader/reader.js';
import { timestampMillis } from '../reader/messages.js';
import './themes.css';
import './code-themes.css';
import { UI_PALETTES, CODE_THEMES, APPEARANCE_DEFAULTS, SOURCE_SWITCH_WIDTHS } from '../core/themes.mjs';
import { READER_APPEARANCE_DEFAULTS, PROMPT_EXPAND_STYLES } from '../core/reader-appearance.mjs';
import { REMOTE_IMAGE_DEFAULTS, REMOTE_IMAGE_MODES } from '../core/remote-images.mjs';
import './reader-appearance.css';
import './revision5-controls.css';
import './thread-header.css';
import { normalizeReadingSourceScope, readingSourceFor, matchesReadingSource } from '../core/reading-identity.mjs';
import { translator, localeCode } from './i18n.js';
import { ActivityWorkspace } from './activity.js';
import './source-switch.css';
import './startup.css';
import './search-settings.css';
import { searchPreferences, appendSearchResults, searchProgressPercent, SEARCH_PERIODS } from './search-state.mjs';
import { startupAppearance } from '../core/startup-appearance.mjs';
import { applyAppearance } from './appearance.js';
import { showStartupLoader } from './startup-loader.js';
import { ProfessionalThreadOverlay } from './professional-thread-overlay.js';
import { createSearchPageVisibility, summarizeVisibleTurns, openedSearchTarget, createThoughtsViewCache, isHiddenViewEntry, isChatGPTSummary, visibleSnippet } from './thoughts-view-state.mjs';
import { classifySearchTurns, searchHitDecision, unknown, validIndex } from '../core/search-visibility-model.mjs';
import { createResourceImageQueue } from './resource-image-queue.mjs';

const $ = (selector,root=document) => root.querySelector(selector);
const $$ = (selector,root=document) => [...root.querySelectorAll(selector)];
const esc = value => String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const icons={
 'header-collapse':'<path d="m7 14.5 5-5 5 5"/>','header-expand':'<path d="m7 9.5 5 5 5-5"/>',
 books:'<path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l3-1 4 15-3 1z"/>',
 archive:'<path d="M4 8h16v12H4zM3 4h18v4H3zM9 12h6"/>',
 server:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M17 6h1M17 17h1"/>',
 chevron:'<path d="m7 10 5 5 5-5"/>',left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',up:'<path d="m7 14 5-5 5 5"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
 settings:'<path d="M9.99 4.98 L10.35 2.64 L13.65 2.64 L14.01 4.98 L15.54 5.62 L17.45 4.22 L19.78 6.55 L18.38 8.46 L19.02 9.99 L21.36 10.35 L21.36 13.65 L19.02 14.01 L18.38 15.54 L19.78 17.45 L17.45 19.78 L15.54 18.38 L14.01 19.02 L13.65 21.36 L10.35 21.36 L9.99 19.02 L8.46 18.38 L6.55 19.78 L4.22 17.45 L5.62 15.54 L4.98 14.01 L2.64 13.65 L2.64 10.35 L4.98 9.99 L5.62 8.46 L4.22 6.55 L6.55 4.22 L8.46 5.62Z"/><circle cx="12" cy="12" r="3.4"/>',
 import:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',folder:'<path d="M3 7V5h6l2 2h10v13H3z"/>',
 transfer:'<path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"/>',refresh:'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/>',
 bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',history:'<path d="M3 4v5h5M3 9a9 9 0 1 1-1 7M12 7v5l3 2"/>',
 resume:'<path d="m8 5 11 7-11 7z"/>',start:'<path d="M5 5v14m4-7 10-7v14z"/>',export:'<path d="M12 16V3m-4 4 4-4 4 4M4 13v7h16v-7"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
 text:'<path d="M4 5h16M12 5v15M8 20h8"/>',sliders:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
 shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',check:'<path d="m5 12 4 4L19 6"/>',alert:'<path d="m12 3 10 18H2zM12 9v5M12 17h.01"/>',
 file:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h6"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',link:'<path d="m9 15 6-6M7 17l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M17 7l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(1 -1) scale(.9)"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>'
};
const providerLabel=value=>({openai:'ChatGPT',anthropic:'Claude',grok:'Grok','google-ai-studio':'Google AI Studio',openrouter:'OpenRouter','lm-studio':'LM Studio',venice:'VeniceAI',gemini:'Gemini',meta:'MetaAI'}[value]||value||'');
const icon=(name,extra='')=>`<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.info}</svg>`;
const button=(action,label,name,cls='',extra='')=>`<button type="button" data-action="${action}" class="${cls}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${name?icon(name):''}<span class="btn-label">${esc(label)}</span></button>`;
const iconButton=(action,label,name,extra='')=>`<button type="button" data-action="${action}" class="icon-button" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${icon(name)}</button>`;
const option=(value,label,selected,help='')=>`<option value="${esc(value)}" ${String(selected)===String(value)?'selected':''} ${help?`title="${esc(help)}" aria-label="${esc(label+': '+help)}"`:''}>${esc(label)}</option>`;
const select=(id,options,value,attributes='')=>`<span class="select-wrap"><select id="${id}" ${attributes}>${options.map(([v,label,help])=>option(v,label,value,help)).join('')}</select>${icon('chevron')}</span>`;
const bridge=window.desktop;
let state={settings:{hideIntermediateJson:false,threadHeaderCollapsed:false,...APPEARANCE_DEFAULTS,...READER_APPEARANCE_DEFAULTS,...REMOTE_IMAGE_DEFAULTS,sourceSwitchWidth:'equal',mode:'local',language:'en',theme:'system',fontSize:'normal',highContrast:false,compact:true,animations:true,listMode:'pages',pageSize:50,sort:'updated',serverUrl:'http://localhost:3000/',serverAddresses:[],localCollection:'all',serverCollection:'all',searchMode:'keyword',searchPanelExpanded:false},reading:{positions:{},bookmarks:[],recent:[]},collections:[],files:[],total:0,page:1,query:'',searchMode:'keyword',provider:'',role:'',period:'all',thread:null,threadRef:null,threadKey:'',threadListDate:'',resourceImageContext:null,resources:null,holidayStatus:null,searchStatus:{},connection:'idle',loading:false,operation:null,dataDir:'',version:'1.5.0',revision:0};
let t=translator('en'),reader=null,listRequest=0,threadRequest=0,threadLoading=false,collectionsRequest=0,modeTransition=0,positionTimer,searchTimer,toastTimer,modalLastFocus,searchHits=[],transferCollections=[],transferLoadedUrl='',savedFind='',findDirection=1,findResult={current:0,total:0};
let workspace='reader',analytics=null,readerListDirty=false;
let sourceSwitchObserver=null,observedSourceSwitch=null;
let threadOverlay=null;
let settingsTab='appearance',readingTab='recent',modalKind='',lastError='',modeStates={local:{query:'',page:1},server:{query:'',page:1}};
const invoke=(action,args={})=>bridge.invoke(action,args);
const tts=new TtsController({invoke,getContext:()=>({sourceId:state.threadKey||''}),settingsIcon:icon('settings'),onTtsEvent:callback=>bridge.onTtsEvent?.(callback),onSettings:()=>showSettings('textToSpeech'),onError:showError});
// Native requests always use the validated bridge; the cache toggle controls persistence only.
const cacheImageResolver=()=>resolveReaderImage;
const queueReaderImage=createResourceImageQueue(4);
function resolveReaderImage(url,options={}){
 return queueReaderImage(()=>loadReaderImage(url,options),{signal:options.signal});
}
async function loadReaderImage(url,{signal,resourceOwner}={}){
 if(signal?.aborted)throw new DOMException('Image request cancelled','AbortError');
 if(!resourceOwner)throw new Error('Image conversation context unavailable');
 resourceOwner.tokenPromise??=invoke('resources.context',resourceOwner.ref).catch(error=>{resourceOwner.tokenPromise=null;throw error;});
 const {contextToken}=await resourceOwner.tokenPromise;
 if(signal?.aborted)throw new DOMException('Image request cancelled','AbortError');
 const requestId=crypto.randomUUID().replaceAll('-','');
 const cancel=()=>{void invoke('resources.cancel',{requestId}).catch(()=>{});};
 signal?.addEventListener('abort',cancel,{once:true});
 try{const result=await invoke('resources.load',{url,contextToken,requestId});if(signal?.aborted)throw new DOMException('Image request cancelled','AbortError');return result?.dataUrl;}
 finally{signal?.removeEventListener('abort',cancel);}
}

function applyResourcesStatus(status){state.resources={...status};resourcesManager.status={...status};reader?.setImageResolver(cacheImageResolver());}

// Preserve the established empty-status presentation using only known originals.
// This cache is populated by explicit thread opens or a returned search page.
const thoughtsView=createThoughtsViewCache(ref=>invoke('thread',ref));
function visibilityFor(item){const key=keyFor(refFor(item));return thoughtsView.get(key)||(key===state.threadKey&&state.thread?thoughtsView.remember(key,state.thread):undefined);}
function visibleTurnCount(item){return visibilityFor(item)?.count??(isChatGPTSummary(item)?null:item.turnCount);}
const searchVisibility=createSearchPageVisibility(resolveSearchPageVisibility);
let readingRenderRequest=0,visibilityJobs=0,emptySearchScope='';
const emptySearchResultKeys=new Set();
const visibilityHitKey=item=>item.passageId??JSON.stringify([item.conversationId||item.id,item.turnIndex,item.role,item.ordinal??item.partIndex??'']);
async function resolveSearchPageVisibility(hits,context){
 const {visibilityRequest=listRequest,...args}=context,decisions=hits.map(unknown),unresolved=[];
 if(visibilityRequest!==listRequest)return {decisions};
 let current;
 for(const [index,hit] of hits.entries()){
  if(state.thread&&keyFor(refFor(hit,args))===state.threadKey){current??=classifySearchTurns(state.thread.turns);decisions[index]=searchHitDecision(hit,current);}
  else unresolved.push([index,hit]);
 }
 if(!unresolved.length)return {decisions};
 try{
  const result=await invoke('search.visibility',{...args,hits:unresolved.map(([,hit])=>hit)});
  for(const [offset,[index]] of unresolved.entries())decisions[index]=result?.decisions?.[offset]||unknown();
  return {decisions};
 }catch(error){
  // Older bridges can expose thread reads without the compact page action.
  // Transport/source failures stay unknown; only unsupported actions fall back.
  if(!/(?:unknown|unsupported|unexpected)[^\n]*(?:action|operation|method)|(?:action|operation|method)[^\n]*(?:unknown|unsupported)/i.test(error?.message||''))return {decisions};
 }
 const groups=new Map();
 for(const [index,hit] of unresolved){
  if(Object.hasOwn(hit,'sourceTurnPosition')?!validIndex(hit.sourceTurnPosition):!validIndex(hit.turnIndex))continue;
  const ref=refFor(hit,args),key=keyFor(ref);
  if(args.mode==='server'?!ref.collection||!ref.sourceFile:!ref.id)continue;
  if(!groups.has(key))groups.set(key,{ref,key,entries:[]});groups.get(key).entries.push([index,hit]);
 }
 const jobs=[...groups.values()];let next=0;
 await Promise.all(Array.from({length:Math.min(4,jobs.length)},async()=>{
  while(next<jobs.length&&visibilityRequest===listRequest){
   const {ref,key,entries}=jobs[next++];
   try{
    const thread=await invoke('thread',ref);if(visibilityRequest!==listRequest)return;
    thoughtsView.remember(key,thread);const classified=classifySearchTurns(thread.turns);
    for(const [index,hit] of entries)decisions[index]=searchHitDecision(hit,classified);
   }catch{ /* An unavailable original remains in the returned page. */ }
  }
 }));
 return {decisions};
}
function refreshSearchVisibility(items,args,request=listRequest){
 visibilityJobs++;
 void searchVisibility.prepare(items,{...args,visibilityRequest:request}).then(()=>{
  if(request!==listRequest||!state.query||state.searchMode==='titles')return;
  for(const item of items){const key=visibilityHitKey(item);if(searchVisibility.entry(item,false)===null)emptySearchResultKeys.add(key);else emptySearchResultKeys.delete(key);}
  renderList();
 }).finally(()=>{visibilityJobs--;});
}
function displayedSearchEntry(item){return state.query&&state.searchMode!=='titles'?searchVisibility.entry(item,state.settings.hideIntermediateJson===true):item;}
const mode=()=>state.settings.mode==='server'?'server':'local';
const collection=()=>state.settings[mode()==='server'?'serverCollection':'localCollection']||'all';
const sourceArgs=()=>({mode:mode(),...(mode()==='server'?{serverUrl:state.settings.serverUrl}:{})});
const isServerSearch=()=>mode()==='server'&&!!state.query&&state.searchMode!=='titles';
const resultCountLabel=()=>formatCount(Math.max(0,state.total-(state.query&&state.searchMode!=='titles'?emptySearchResultKeys.size:0)))+(isServerSearch()&&state.totalKnown===false?'+':'');
const canLoadMore=()=>isServerSearch()?state.hasMore===true:state.query&&state.localSearchSession?state.page*(Number(state.settings.pageSize)||50)<state.total:state.files.length<state.total;
function resetServerSearch(){state.searchSession=null;state.searchRequestKey='';state.searchInfo=null;state.totalKnown=true;state.hasMore=false;state.loadedPage=0;state.searchError=false;state.failedPage=0;}
resetServerSearch();
const setStatus=text=>{const e=$('#statusText');if(e)e.textContent=text;};
const applyTheme=()=>applyAppearance(state.settings);
function restoreSearchPreferences(){const value=searchPreferences(state.settings,mode());state.searchMode=value.mode;state.provider=value.provider;state.role=value.role;state.period=value.period||'all';}
let localSearchRun=null,localSearchSerial=0;
function resetLocalSearch(){localSearchRun=null;state.searchIncomplete=false;state.localSearchSession=null;state.localSearchKey='';state.localSearchHits=null;renderSearchProgress();}
function renderSearchProgress(){const node=$('#searchProgress');if(!node)return;const run=localSearchRun,percent=run?.partial?searchProgressPercent(run.progress):null;node.hidden=!run?.partial||!state.loading;node.innerHTML=percent==null?'':`<span>${esc(t('searchEstimated',{percent}))}</span><progress max="100" value="${percent}" aria-label="${esc(t('searchEstimated',{percent}))}"></progress>`;}
function receiveSearchProgress(progress){
 const run=localSearchRun;if(!run||progress.searchId!==run.id||!state.loading)return;run.progress=progress;
 if(progress.phase==='search-results'){
  run.partial=true;run.results=appendSearchResults(run.results,progress.results||[]);
  state.files=run.results.slice(0,Number(state.settings.pageSize)||50);state.total=run.results.length;state.page=1;state.searchIncomplete=true;
  const list=$('#conversationList'),scroll=list?.scrollTop||0,focused=document.activeElement?.closest('.conversation-row'),focusedIndex=focused&&list?.contains(focused)?focused.dataset.index:null;
  renderList();if(focusedIndex!==null)$(`.conversation-row[data-index="${focusedIndex}"]`,list)?.focus({preventScroll:true});if(list)list.scrollTop=scroll;
  refreshSearchVisibility(state.files,sourceArgs());
 }renderSearchProgress();
}
function toast(message,error=false){clearTimeout(toastTimer);$('#toastRoot').innerHTML=`<div class="toast ${error?'error':''}" role="status">${icon(error?'alert':'check')}<span>${esc(message)}</span></div>`;toastTimer=setTimeout(()=>$('#toastRoot').replaceChildren(),error?6500:3500);}
function showError(error){const message=error?.message||String(error);lastError=message;toast(message,true);setStatus(message);}
async function safe(task){try{return await task();}catch(error){showError(error);return null;}}
function dateLabel(value){const ms=timestampMillis(value);if(ms===null)return '';const date=new Date(ms);return new Intl.DateTimeFormat(localeCode(state.settings.language),{day:'numeric',month:'short',year:date.getFullYear()===new Date().getFullYear()?undefined:'numeric'}).format(date);}
function formatCount(number){return new Intl.NumberFormat(localeCode(state.settings.language)).format(number||0);}
function canonicalUrl(url){try{const u=new URL(url);return u.href.replace(/\/+$/,'');}catch{return String(url||'').replace(/\/+$/,'');}}
function refFor(item,override={}){return {mode:mode(),serverUrl:mode()==='server'?canonicalUrl(state.settings.serverUrl):'',id:item.id||item.conversationId,collection:item.collection||collection(),sourceFile:item.sourceFile||item.file||item.path||'',conversationKey:item.conversationKey||item.conversation_key||'',...override};}
function keyFor(ref){if(ref.mode==='local')return JSON.stringify({mode:'local',id:ref.id||''});return JSON.stringify({mode:ref.mode,serverUrl:ref.mode==='server'?canonicalUrl(ref.serverUrl):'',id:ref.id||'',collection:ref.collection||'',sourceFile:ref.sourceFile||'',conversationKey:ref.conversationKey||''});}
function refFromEntry(entry){
 const source=readingSourceFor(entry);if(!source)return null;
 const fallback=entry.ref||entry.position?.ref||{};let keyed=null;
 try{if(readingSourceFor(entry.key))keyed=JSON.parse(entry.key);}catch{}
 // Keep legacy navigation details, but the persistent key owns its source.
 return {...fallback,...(keyed||{}),...source,...(source.mode==='local'?{serverUrl:''}:{})};
}
const activeReadingSource=()=>normalizeReadingSourceScope(sourceArgs());
function readingSourceContext(scope,id){return `<div id="${id}" class="reading-source-context" data-reading-mode="${esc(scope.mode)}" ${scope.mode==='server'?`data-server-url="${esc(scope.serverUrl)}"`:''}><span class="fine">${esc(t(scope.mode==='server'?'readingScopeServer':'readingScopeLocal'))}</span>${scope.mode==='server'?`<span class="reading-source-address">${esc(scope.serverUrl)}</span>`:''}</div>`;}
function normalizeReading(value){return {positions:{},bookmarks:[],recent:[],...(value||{})};}
async function saveSettings(values){const oldVisibility=state.settings.hideIntermediateJson===true;state.settings=await invoke('settings.save',{values});t=translator(state.settings.language);applyTheme();reader?.setSettings(state.settings);if(oldVisibility!==(state.settings.hideIntermediateJson===true))renderList();return state.settings;}

function analyticsContext(){return {mode:mode(),serverUrl:state.settings.serverUrl,collection:collection(),collections:state.collections,t,locale:localeCode(state.settings.language)};}
function bindAnalytics(){
 analytics ||= new ActivityWorkspace({invoke,getContext:analyticsContext,onNotice:toast,onOpenThread:async item=>{setWorkspace('reader');await openThread(item);},onCollectionChange:async value=>{await saveSettings({[mode()==='server'?'serverCollection':'localCollection']:value});state.page=1;readerListDirty=true;renderCollections();}});
 analytics.attach($('#analyticsWorkspace'));setWorkspace(workspace,false);
}
function setWorkspace(next,focus=true){
 const changed=workspace!==next;if(changed&&next==='analytics'){flushPosition();tts.stop(true);}workspace=next==='analytics'?'analytics':'reader';
 const shell=$('.shell');if(!shell)return;shell.dataset.workspace=workspace;
 const reading=workspace==='reader';for(const pane of [$('.shell>.sidebar'),$('.shell>.content-pane')]){if(pane){pane.hidden=!reading;pane.inert=!reading;}}
 const toggle=$('.workspace-switch');if(toggle){toggle.dataset.active=workspace;for(const button of $$('button',toggle))button.setAttribute('aria-pressed',String(button.dataset.action===(reading?'workspace-reader':'workspace-analytics')));}
 reader?.setActive(reading);threadOverlay?.sync();analytics?.setActive(!reading);if(reading&&readerListDirty){readerListDirty=false;safe(()=>loadFiles());}if(changed&&focus){if(reading)$('#threadHeader h1, #readerHost .welcome h1')?.focus({preventScroll:true});else $('#analyticsWorkspace h1')?.focus({preventScroll:true});}
}
function syncSourceSwitch(next=mode()){
 const toggle=$('.header-source-switch');if(!toggle)return;
 toggle.dataset.active=next;
 for(const button of $$('button',toggle))button.setAttribute('aria-pressed',String(button.dataset.action===`mode-${next}`));
 const selected=$(`button[data-action="mode-${next}"]`,toggle);if(!selected)return;
 // Keep fractional widths at unequal ratios and zoom; offsetLeft/offsetWidth
 // round to whole pixels, shifting the highlight away from its button edges.
 const bounds=selected.getBoundingClientRect(),parentBounds=toggle.getBoundingClientRect();
 const borderLeft=parseFloat(getComputedStyle(toggle).borderLeftWidth)||0;
 toggle.style.setProperty('--source-x',`${bounds.left-parentBounds.left-borderLeft}px`);
 toggle.style.setProperty('--source-width',`${bounds.width}px`);
 if(!toggle.dataset.indicatorReady){
  // Establish the initial geometry before enabling transitions: startup never slides from zero.
  getComputedStyle(toggle,'::before').transform;
  toggle.dataset.indicatorReady='true';
 }
}
function bindSourceSwitch(){
 const toggle=$('.header-source-switch');
 if(toggle!==observedSourceSwitch){
  sourceSwitchObserver?.disconnect();observedSourceSwitch=toggle;
  sourceSwitchObserver=toggle?new ResizeObserver(()=>syncSourceSwitch()):null;
  if(toggle)sourceSwitchObserver.observe(toggle);
 }
 syncSourceSwitch();
}
function mountShell(markup,preserveHeader){
 const previousShell=$('#app>.shell'),previousHeader=previousShell&&$('.app-header',previousShell);
 if(!preserveHeader||!previousHeader){$('#app').innerHTML=markup;return;}
 const template=document.createElement('template');template.innerHTML=markup;
 const nextShell=template.content.firstElementChild,nextHeader=$('.app-header',nextShell);
 // Keep the source buttons and all their ancestors connected so the sliding indicator
 // continues across the workspace rebuild and keyboard focus remains on the chosen source.
 for(const selector of ['.brand','.workspace-switch','.header-actions'])$(selector,previousHeader).replaceWith($(selector,nextHeader));
 const source=$('.header-source-switch',previousHeader),nextSource=$('.header-source-switch',nextHeader);
 source.setAttribute('aria-label',nextSource.getAttribute('aria-label'));
 for(const button of $$('button',source)){
  const nextButton=$(`[data-action="${button.dataset.action}"]`,nextSource);
  for(const name of ['title','aria-label'])button.setAttribute(name,nextButton.getAttribute(name));
  if(button.innerHTML!==nextButton.innerHTML)button.innerHTML=nextButton.innerHTML;
 }
 previousShell.dataset.workspace=nextShell.dataset.workspace;
 for(const child of [...previousShell.children])if(child!==previousHeader)child.remove();
 for(const child of [...nextShell.children])if(child!==nextHeader)previousShell.append(child);
}
function renderShell({preserveHeader=false}={}){
 tts.detach();
 threadOverlay?.destroy();threadOverlay=null;
 reader?.destroy();reader=null;
 const expanded=!!state.settings.searchPanelExpanded;
 mountShell(`<div class="shell" data-workspace="${workspace}">
 <header class="app-header">
  <div class="brand"><span class="brand-mark">${icon('books')}</span><div><div class="brand-name">ThreadShelf</div><div class="brand-subtitle">Local Reader <span aria-hidden="true">/</span> ${esc(state.version)}${window.__THREADSHELF_PREVIEW?' · Preview':''}</div></div></div>
  <div class="mode-switch header-source-switch" role="group" aria-label="${esc(t('sources'))}"><button type="button" data-action="mode-local" aria-pressed="${mode()==='local'}" title="${esc(t('local'))}" aria-label="${esc(t('local'))}">${icon('archive')}<span>${esc(t('local'))}</span></button><button type="button" data-action="mode-server" aria-pressed="${mode()==='server'}" title="${esc(t('server'))}" aria-label="${esc(t('server'))}">${icon('server')}<span class="source-label-full">${esc(t('server'))}</span><span class="source-label-compact" aria-hidden="true">${esc(t('workspaceServer'))}</span></button></div>
  <div class="workspace-switch" data-active="${workspace}" role="group" aria-label="${esc(t('workspace'))}"><button type="button" data-action="workspace-reader" aria-pressed="${workspace==='reader'}" title="${esc(t('workspaceReader'))}">${icon('books')}<span>${esc(t('workspaceReader'))}</span></button><button type="button" data-action="workspace-analytics" aria-pressed="${workspace==='analytics'}" title="${esc(t(mode()==='server'?'serverInsights':'activityTitle'))}">${icon('grid')}<span>${esc(t(mode()==='server'?'workspaceInsights':'activityTitle'))}</span></button></div>
  <div class="header-actions">${button('import-dialog',t('import'),'import','primary')}${button('transfer-dialog',t('copyServer'),'transfer')}${button('reading-dialog',t('savedReading'),'bookmark')}<span class="header-divider"></span>${iconButton('settings',t('settings'),'settings')}${iconButton('about',t('about'),'info')}</div>
 </header>
 <aside class="sidebar" aria-label="${esc(t('conversations'))}">
  <div class="collection-toolbar"><label class="sr-only" for="collectionSelect">${esc(t('collections'))}</label>${icon('archive')}<div class="collection-select">${select('collectionSelect',[["all",t('allCollections')]],collection(),`aria-label="${esc(t('collections'))}"`)}</div>${iconButton('refresh',t('refresh'),'refresh')}</div>
  <section class="archive-search-section ${expanded?'is-expanded':''}">
   <div class="search-toggle-row"><button type="button" id="searchToggle" data-action="search-toggle" aria-expanded="${expanded}" aria-controls="archiveSearchDrawer">${icon('search')}<span class="search-toggle-label">${esc(t('search'))}</span><span id="searchSummary" class="search-summary"></span><span id="searchSummaryCount" class="search-summary-count" hidden></span>${icon('chevron','search-toggle-chevron')}</button><button class="collapsed-search-clear" type="button" data-action="clear-search" aria-label="${esc(t('clearSearch'))}" title="${esc(t('clearSearch'))}" ${state.query&&!expanded?'':'hidden'}>${icon('close')}</button></div>
   <div id="archiveSearchDrawer" class="archive-search-drawer" ${expanded?'':'inert'}><div class="archive-search-inner"><div class="search-controls">
    <form id="searchForm"><div class="search-field">${icon('search')}<input id="archiveSearch" type="search" placeholder="${esc(t('searchPlaceholder'))}" aria-label="${esc(t('search'))}" value="${esc(state.query)}" autocomplete="off"><button class="clear-search" type="button" data-action="clear-search" aria-label="${esc(t('clearSearch'))}" ${state.query?'':'hidden'}>${icon('close')}</button></div></form>
    <div class="search-meta"><button type="button" data-action="search-options">${icon('sliders')}<span id="searchModeLabel">${esc(searchMethodLabel())}</span>${icon('chevron')}</button><button type="button" data-action="search-run" title="${esc(t('search'))}">${esc(t('search'))}${icon('right')}</button></div><p id="searchMethodHelp" class="sr-only">${esc(searchMethodHelp())}</p>
   </div></div></div>
  </section>
  <div class="list-heading"><span class="list-total"><span id="listLabel">${esc(t('conversations'))}</span><span id="listCount">0</span></span><div class="list-sort">${select('listSort',[['updated',t('updated')],['title',t('title')],['length',t('length')]],state.settings.sort,`aria-label="${esc(t('sort'))}"`)}</div></div>
  <div id="conversationList" class="conversation-list" aria-label="${esc(t('conversations'))}"></div><div id="listFooter" class="list-footer"></div>
 </aside>
 <main class="content-pane" aria-label="${esc(t('reading'))}"><div id="operationBanner" hidden></div><section id="threadHeader" class="thread-heading" hidden></section><form id="readerSearch" class="reader-search" hidden><div class="reader-find-field"><input id="readerFindInput" type="search" placeholder="${esc(t('findPlaceholder'))}" aria-label="${esc(t('findInChat'))}" autocomplete="off"><button id="readerFindClear" type="button" class="find-clear" data-action="find-clear" title="${esc(t('clearFind'))}" aria-label="${esc(t('clearFind'))}" hidden>${icon('close')}</button></div><span class="fine" id="findCount"></span>${iconButton('find-prev',t('previous'),'up')}${iconButton('find-next',t('next'),'chevron')}${iconButton('find-close',t('closeFind'),'close')}</form><div id="readerHost"></div></main>
 <main id="analyticsWorkspace" class="analytics-workspace" aria-label="${esc(t(mode()==='server'?'serverInsights':'activityTitle'))}" hidden inert></main>
 <footer class="statusbar"><div id="sourceCaption" class="source-caption"></div><div class="status-main"><span id="statusText"></span><span id="searchProgress" class="search-progress" hidden></span></div><span class="status-version">${esc(t('tagline'))}</span></footer></div>`,preserveHeader);
 bindSourceSwitch();
 $('#app').setAttribute('aria-busy','false');
 $('#conversationList').addEventListener('scroll',event=>{const pane=event.currentTarget;if(state.settings.listMode==='scroll'&&!state.loading&&!state.searchError&&!state.searchIncomplete&&canLoadMore()&&pane.scrollTop+pane.clientHeight>=pane.scrollHeight-120){state.page++;safe(()=>loadFiles(true));}});
 reader=new ReaderView({container:$('#readerHost'),onPosition:savePosition,onBookmark:saveBookmark,onExternal:url=>safe(()=>invoke('external.open',{url})),resolveImage:cacheImageResolver(),t,settings:state.settings,holidayStatus:state.holidayStatus});
 tts.attach($('#readerHost'));
 threadOverlay=new ProfessionalThreadOverlay({pane:$('.content-pane'),position:reader.position,onLayout:()=>reader?.scheduleNavigatorTracking()});
 reader.setActive(workspace==='reader');
 renderCaption();renderCollections();renderSearchSummary();renderList();renderThreadHeader();renderOperation();
 if(state.thread)safe(()=>showCurrentThread());else renderWelcome();
 bindAnalytics();
}
function renderCaption(){const node=$('#sourceCaption');if(!node)return;const server=mode()==='server';const caption=server?`${t('server')} · ${state.connection==='loading'?t('connecting'):state.connection==='ready'?t('connected'):t('notConnected')}`:t(state.connection==='error'?'managerRecoveryTitle':'offlineReady');node.innerHTML=`<span class="status-dot ${state.connection==='error'?'error':server&&state.connection!=='ready'?'offline':''}"></span><span title="${esc(server?`${caption} · ${state.settings.serverUrl}`:caption)}">${esc(caption)}</span>`;}
function searchMethodLabel(method=state.searchMode){if(mode()==='server')return t(method==='semantic'?'serverMeaning':method==='keyword'?'serverText':'titles');return t(method);}
function searchMethodHelp(method=state.searchMode){if(mode()==='server')return t(method==='titles'?'quickServerHelp':method==='semantic'?'serverMeaningHelp':'serverTextHelp');return t({titles:'quickLocalHelp',keyword:'textSearchHelp',exact:'exactSearchHelp',fuzzy:'fuzzySearchHelp',semantic:'localMeaningHelp',hybrid:'hybridSearchHelp',ollama:'ollamaSearchHelp'}[method]||'textSearchHelp');}
function renderSearchSummary(){const summary=$('#searchSummary');if(!summary)return;const full=state.query||searchMethodLabel();summary.textContent=full;summary.title=full;summary.classList.toggle('has-query',!!state.query);const count=$('#searchSummaryCount');count.hidden=!state.query;count.textContent=state.loading&&state.query&&!state.files.length?'…':resultCountLabel();const clear=$('.collapsed-search-clear');if(clear)clear.hidden=!state.query||!!state.settings.searchPanelExpanded;$('#searchModeLabel').textContent=searchMethodLabel();$('#searchMethodHelp').textContent=searchMethodHelp();const chooser=$('[data-action="search-options"]');chooser.title=searchMethodHelp();chooser.setAttribute('aria-describedby','searchMethodHelp');}
async function setSearchExpanded(expanded,focus=false){const section=$('.archive-search-section'),drawer=$('#archiveSearchDrawer');state.settings.searchPanelExpanded=expanded;section.classList.toggle('is-expanded',expanded);$('#searchToggle').setAttribute('aria-expanded',String(expanded));drawer.inert=!expanded;renderSearchSummary();if(focus){$('#archiveSearch').focus();$('#archiveSearch').select();}await saveSettings({searchPanelExpanded:expanded});}
function renderCollections(){const node=$('#collectionSelect');if(!node)return;node.innerHTML=option('all',t('allCollections'),collection())+state.collections.filter(c=>Number(c.count)>0).map(c=>option(c.name,`${c.name} (${formatCount(c.count)})`,collection())).join('');}
function renderList(){
 const list=$('#conversationList');if(!list)return;const displayRows=state.files.map((item,index)=>({item:displayedSearchEntry(item),index})).filter(row=>row.item);
 const pendingSearch=!!state.query&&state.loading&&!state.files.length;$('#listLabel').textContent=t(state.query?'results':'conversations');$('#listCount').textContent=pendingSearch?'…':resultCountLabel();
 const ranked=!!state.query&&state.searchMode!=='titles';const sortSelect=$('#listSort');sortSelect.disabled=ranked;sortSelect.innerHTML=ranked?option('relevance',t(mode()==='server'?'serverOrder':'relevance'),'relevance'):[['updated',t('updated')],['title',t('title')],['length',t('length')]].map(([value,label])=>option(value,label,state.settings.sort)).join('');renderSearchSummary();
 if(state.loading&&state.files.length===0)list.innerHTML=`<div class="list-empty">${icon('refresh','busy-spin')}<p>${esc(t('loading'))}</p>${state.query?button('cancel-search',t('cancel'),'close','secondary'):''}</div>`;
 else if(state.connection==='error')list.innerHTML=`<div class="list-empty">${icon('alert')}<p>${esc(t(mode()==='server'?'loadFailed':'managerRecoveryTitle'))}</p>${button(mode()==='server'?'refresh':'manager-settings',t(mode()==='server'?'retry':'databaseManager'),'refresh','secondary')}</div>`;
 else if(!displayRows.length)list.innerHTML=`<div class="list-empty">${esc(t(state.query?'noResults':'emptyList'))}</div>`;
 else list.innerHTML=displayRows.map(({item,index})=>{
  const active=state.threadKey&&(state.thread?.id===String(item.id||item.conversationId)||keyFor(refFor(item))===state.threadKey);
  const excerpt=visibleSnippet(item,visibilityFor(item)).replace(/\s+/g,' ').slice(0,250),turnCount=visibleTurnCount(item);
  return `<button type="button" class="conversation-row ${active?'active':''}" data-action="open-thread" data-index="${index}" ${active?'aria-current="true"':''}><span class="conversation-title">${esc(item.title||item.conversationKey||t('untitled'))}</span>${excerpt?`<span class="search-excerpt">${esc(excerpt)}</span>`:''}<span class="conversation-meta"><span class="provider-tag">${esc(providerLabel(item.provider)||item.collection||'')}</span>${turnCount!=null?`<span aria-label="${esc(t('messages',{count:turnCount}))}">· ${formatCount(turnCount)}</span>`:''}<span class="meta-date">${esc(dateLabel(item.lastTurnAt||item.updatedAt||item.updated_at))}</span></span></button>`;
 }).join('');
 if(pendingSearch){$('#listFooter').innerHTML=`<span class="fine">${esc(t('searchBusy'))}</span>`;return;}
 const pageSize=Number(state.settings.pageSize)||50,pages=Math.max(1,Math.ceil(state.total/pageSize));
 const pagedServer=isServerSearch(),unknown=pagedServer&&state.totalKnown===false;
 const nextDisabled=state.loading||(pagedServer?!state.hasMore:state.page>=pages);
 const pageLabel=unknown?t('pageUnknown',{page:state.page}):t('pageOf',{page:state.page,pages});
 let controls=state.settings.listMode==='scroll'?`<span>${formatCount(state.files.length)} / ${resultCountLabel()}</span><button type="button" class="load-more" data-action="load-more" ${state.loading||!canLoadMore()?'disabled':''}>${esc(t('loadMore'))}${icon('chevron')}</button>`:`${iconButton('page-prev',t('previous'),'left',state.page<=1||state.loading?'disabled':'')}<span>${esc(pageLabel)}</span>${iconButton('page-next',t('next'),'right',nextDisabled?'disabled':'')}`;
 if(state.loading&&state.query)controls=`<span class="fine">${esc(t('searchBusy'))}</span>${button('cancel-search',t('cancel'),'close','secondary')}`;
 if(state.searchError&&pagedServer)controls=`<span class="fine">${esc(t('searchIncomplete'))}</span>${button('search-retry',t('retry'),'refresh','secondary')}`;
 if(state.searchIncomplete&&!state.loading)controls=`<span class="search-incomplete" role="status">${esc(t('searchPartialKept',{count:formatCount(state.files.length)}))}</span>`;
 if(state.searchIncomplete&&state.loading)controls=`<span class="fine">${esc(t('searchPartialLive',{count:formatCount(state.files.length)}))}</span>${button('cancel-search',t('cancel'),'close','secondary')}`;
 const support=pagedServer&&state.searchInfo?.paginationRequiresUpdate?`<div class="server-search-support"><button type="button" data-action="server-search-setup" title="${esc(t('serverMeaningLimited'))}">${icon('info')}<span>${esc(t('serverSearchSetup'))}</span></button></div>`:'';
 $('#listFooter').innerHTML=`<div class="list-footer-controls">${controls}</div>${support}`;

}
function renderWelcome(){
 if(state.thread)return;
 tts.stop(true);
 const server=mode()==='server',hasData=state.total>0;
 if(!server&&state.connection==='error'){$('#readerHost > .welcome')?.remove();$('#readerHost').insertAdjacentHTML('beforeend',`<section class="welcome reader-welcome"><div class="welcome-inner"><div class="welcome-symbol">${icon('alert')}</div><h1 tabindex="-1">${esc(t('managerRecoveryTitle'))}</h1><p>${esc(t('managerReaderRecoveryHelp'))}</p><div class="welcome-actions">${button('manager-settings',t('databaseManager'),'archive','primary')}${button('refresh',t('retry'),'refresh','secondary')}</div></div></section>`);reader?.setWelcome(!threadLoading);return;}
 $('#readerHost > .welcome')?.remove();
 $('#readerHost').insertAdjacentHTML('beforeend',`<section class="welcome reader-welcome"><div class="welcome-inner"><div class="welcome-symbol">${icon(server?'server':'books')}</div><div class="eyebrow">${esc(t('welcomeEyebrow'))}</div><h1 tabindex="-1">${esc(t(server?'serverWelcome':hasData?'selectTitle':'welcomeTitle'))}</h1><p>${esc(t(server?'serverWelcomeBody':hasData?'selectBody':'welcomeBody'))}</p><div class="welcome-actions">${server?button('connect',t('connect'),'link','primary'):button('import-dialog',t('importFiles'),'import','primary')}${button(server?'transfer-dialog':'reading-dialog',t(server?'copyServer':'savedReading'),server?'transfer':'bookmark','secondary')}</div><div class="welcome-footnote">${icon(server?'info':'shield')}<p>${esc(t(server?'serverPrivacy':'welcomePrivacy'))}</p></div></div></section>`);
 reader?.setWelcome(!threadLoading);
}
function renderThreadHeader(){cancelThreadHeaderMotion();const node=$('#threadHeader');if(!node)return;if(!state.thread){node.hidden=true;node.replaceChildren();$('#readerSearch').hidden=true;return;}node.hidden=false;const collapsed=state.settings.threadHeaderCollapsed===true;node.classList.toggle('thread-heading-collapsed',collapsed);const provider=providerLabel(state.thread.provider)||state.thread.collection||'',date=dateLabel([state.thread.lastTurnAt,state.thread.updatedAt,state.thread.updated_at,state.threadListDate].find(value=>value!==undefined&&value!==null&&value!==''));const title=state.thread.title||t('untitled');node.innerHTML=`<div class="thread-heading-top"><div class="thread-heading-copy"><span class="eyebrow">${esc(t(mode()==='local'?'localOnly':'serverOnly'))}</span><h1 tabindex="-1" title="${esc(title)}">${esc(title)}</h1></div><div class="thread-compact-context" ${collapsed?'':'hidden'}><span class="thread-compact-provider">${esc(provider)}</span>${date?`<span class="thread-compact-date">${esc(date)}</span>`:''}</div><div class="thread-heading-controls">${iconButton('toggle-thread-header',t(collapsed?'expand':'collapse'),collapsed?'header-expand':'header-collapse',`aria-expanded="${!collapsed}" aria-controls="threadHeaderDetails"`)}${iconButton('close-thread',t('closeConversation'),'close')}</div></div><div id="threadHeaderDetails" ${collapsed?'hidden':''}><div class="thread-meta"><span>${esc(providerLabel(state.thread.provider)||state.thread.collection||'')}</span><span aria-hidden="true">·</span><span>${esc(t('messages',{count:summarizeVisibleTurns(state.thread).count}))}</span><span aria-hidden="true">·</span><span class="identity" title="${esc(`${state.threadRef?.serverUrl||t('local')} / ${state.thread.collection||''} / ${state.thread.sourceFile||''} / ${state.thread.conversationKey||''}`)}">${esc(state.thread.sourceFile||state.thread.collection||'')}</span></div><div class="thread-tools">${button('resume',t('resume'),'resume')}${button('read-start',t('readStart'),'start')}<span class="separator"></span>${button('bookmarks-dialog',t('bookmarks'),'bookmark')}<span class="tool-spacer"></span>${button('find-open',t('findInChat'),'search')}${button('export-dialog',t('export'),'export')}</div></div>`;}
// Animate only an explicit toggle. Conversation/mode changes restore the saved
// position immediately, and an interrupted toggle starts at its current height.
let threadHeaderMotion=null;
function cancelThreadHeaderMotion(){
 const motion=threadHeaderMotion;if(!motion)return;threadHeaderMotion=null;
 motion.animation.cancel();motion.node.classList.remove('thread-heading-animating');
 if(motion.details){motion.details.hidden=motion.collapsed;motion.details.inert=false;motion.details.removeAttribute('aria-hidden');}
}
function captureThreadHeaderMotion(){
 const node=$('#threadHeader');
 const enabled=typeof node?.animate==='function'&&!node.hidden&&state.settings.animations!==false&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const style=enabled?getComputedStyle(node):null;
 const from=style?{height:`${node.getBoundingClientRect().height}px`,paddingTop:style.paddingTop,paddingRight:style.paddingRight,paddingBottom:style.paddingBottom,paddingLeft:style.paddingLeft}:null;
 cancelThreadHeaderMotion();return from;
}
function animateThreadHeader(from){
 const node=$('#threadHeader');if(!from||!node||node.hidden)return;
 const style=getComputedStyle(node),to={height:`${node.getBoundingClientRect().height}px`,paddingTop:style.paddingTop,paddingRight:style.paddingRight,paddingBottom:style.paddingBottom,paddingLeft:style.paddingLeft};
 const collapsed=state.settings.threadHeaderCollapsed===true,details=$('#threadHeaderDetails');
 // Keep the detail rows in the closing panel until the roll finishes, without
 // letting their disappearing controls receive focus or pointer interaction.
 if(collapsed&&details){details.hidden=false;details.inert=true;details.setAttribute('aria-hidden','true');}
 node.classList.add('thread-heading-animating');
 const animation=node.animate([from,to],{duration:240,easing:'cubic-bezier(.2,.7,.2,1)'});
 const motion=threadHeaderMotion={node,animation,details,collapsed};
 animation.finished.then(()=>{if(threadHeaderMotion!==motion)return;cancelThreadHeaderMotion();threadOverlay?.sync();},()=>{});
}
let threadHeaderSaveRequest=0;
async function toggleThreadHeader(){
 const request=++threadHeaderSaveRequest,previous=state.settings.threadHeaderCollapsed===true,threadKey=state.threadKey;
 const heldFocus=document.activeElement===$('#threadHeader [data-action="toggle-thread-header"]');
 const from=captureThreadHeaderMotion();
 state.settings.threadHeaderCollapsed=!previous;renderThreadHeader();animateThreadHeader(from);threadOverlay?.sync();
 if(heldFocus)$('#threadHeader [data-action="toggle-thread-header"]')?.focus({preventScroll:true});
 // A reply may arrive after another click. Persist only this preference and
 // never replace current UI settings with the response's older snapshot.
 try{await invoke('settings.save',{values:{threadHeaderCollapsed:!previous}});}
 catch(error){if(request!==threadHeaderSaveRequest)return;const restoreFocus=state.threadKey===threadKey&&document.activeElement===$('#threadHeader [data-action="toggle-thread-header"]');state.settings.threadHeaderCollapsed=previous;renderThreadHeader();threadOverlay?.sync();if(restoreFocus)$('#threadHeader [data-action="toggle-thread-header"]')?.focus({preventScroll:true});throw error;}
}

async function showCurrentThread(targetTurn){if(!state.thread||!reader)return;$('#readerHost > .welcome')?.remove();const key=state.threadKey;await reader.show(state.thread,{key,imageContext:{resourceOwner:state.resourceImageContext},query:state.searchMode==='titles'&&mode()==='server'?'':state.query,position:targetTurn===undefined?state.reading.positions[key]:undefined,targetTurn,bookmarks:state.reading.bookmarks.filter(b=>b.key===key)});}

async function loadCollections(){thoughtsView.clear();emptySearchResultKeys.clear();emptySearchScope='';++readingRenderRequest;const request=++collectionsRequest,active=mode(),url=state.settings.serverUrl;state.connection=active==='server'?'loading':'idle';renderCaption();try{const response=await invoke('collections',sourceArgs());if(request!==collectionsRequest||active!==mode()||(active==='server'&&url!==state.settings.serverUrl))return;state.collections=(response.collections||[]).filter(c=>Number(c.count)>0);state.connection=active==='server'?'ready':'idle';if(collection()!=='all'&&!state.collections.some(c=>c.name===collection()))await saveSettings({[active==='server'?'serverCollection':'localCollection']:'all'});renderCaption();renderCollections();await loadFiles();analytics?.contextChanged();}catch(error){if(request!==collectionsRequest||active!==mode()||(active==='server'&&url!==state.settings.serverUrl))return;state.connection='error';state.files=[];state.total=0;state.loading=false;renderCaption();renderList();renderWelcome();showError(error);}}
async function loadFiles(append=false){
 const request=++listRequest,args=sourceArgs(),pagedServer=isServerSearch(),localRanked=mode()==='local'&&!!state.query;
 const scope=JSON.stringify([args,state.query,collection(),state.searchMode,state.provider,state.role,state.period]);if(scope!==emptySearchScope){emptySearchScope=scope;emptySearchResultKeys.clear();}
 if(visibilityJobs){await invoke('operation.cancel',{scope:'search'}).catch(()=>{});if(request!==listRequest)return;}
 const searchKey=pagedServer?JSON.stringify([canonicalUrl(state.settings.serverUrl),state.query.trim(),collection(),state.searchMode,state.provider,state.role,Number(state.settings.pageSize),state.settings.listMode]):'';
 const sameSearch=pagedServer&&state.searchRequestKey===searchKey;
 const previous=sameSearch?{files:state.files,page:state.loadedPage||1,total:state.total,totalKnown:state.totalKnown,hasMore:state.hasMore}:null;
 if(pagedServer&&!sameSearch){resetServerSearch();state.searchRequestKey=searchKey;state.page=1;state.total=0;}
 else if(!pagedServer)resetServerSearch();
 const localKey=localRanked?JSON.stringify([state.query.trim(),collection(),state.searchMode,state.provider,state.role,state.period,state.settings.sort,state.settings.ollamaUrl,state.settings.ollamaModel,Number(state.settings.pageSize),state.settings.listMode]):'';
 const sameLocal=localRanked&&state.localSearchKey===localKey;
 if(localRanked&&!sameLocal){resetLocalSearch();state.localSearchKey=localKey;state.page=1;state.total=0;}
 else if(!localRanked)resetLocalSearch();
 const requestedPage=state.page,previousFiles=state.files;state.loading=true;state.searchError=false;state.searchIncomplete=false;if(!append)state.files=[];renderList();setStatus(t(state.query?'searchBusy':'loading'));
 const run=localRanked?{id:`local-${++localSearchSerial}`,results:[],partial:false,progress:null}:null;if(run)localSearchRun=run;renderSearchProgress();
 try{
  if(state.query&&state.searchMode!=='titles'){
   const result=await invoke('search',{...args,q:state.query,collection:collection(),searchMode:state.searchMode,limit:1000,provider:state.provider||undefined,role:state.role||undefined,ollamaUrl:state.settings.ollamaUrl,ollamaModel:state.settings.ollamaModel,...(pagedServer?{page:state.page,pageSize:Number(state.settings.pageSize),searchSession:state.searchSession||undefined}:{period:state.period,searchId:run.id,page:state.page,pageSize:Number(state.settings.pageSize),searchSession:state.localSearchSession||undefined})});
   if(request!==listRequest)return;
   const rawSearchHits=result.results||[];searchHits=rawSearchHits;if(result.sessionRestarted)emptySearchResultKeys.clear();
   if(pagedServer){
    state.searchSession=result.searchSession||null;state.searchInfo=result.searchInfo||null;state.totalKnown=result.totalKnown!==false;state.hasMore=result.hasMore===true;state.total=Math.max(rawSearchHits.length,Number(result.total)||0);state.page=Math.max(1,Number(result.page)||state.page);state.loadedPage=state.page;
    state.files=append&&sameSearch&&!result.sessionRestarted&&state.page===requestedPage?[...previous.files,...searchHits]:searchHits;
   }else if(result.searchSession){
    state.localSearchSession=result.searchSession;if(append&&result.sessionRestarted){state.page=1;state.files=[];return loadFiles();}state.total=Number(result.total)||rawSearchHits.length;state.page=Math.max(1,Number(result.page)||state.page);state.files=append&&sameLocal&&!result.sessionRestarted&&state.page===requestedPage?[...previousFiles,...searchHits]:searchHits;
    if(result.notice)toast(result.notice);else if(result.matchedTotal>state.total)toast(t('searchLimited',{shown:formatCount(state.total),total:formatCount(result.matchedTotal)}));
   }else{
    // The offline preview and older compatible bridges return the whole bounded list.
    state.total=searchHits.length;state.page=Math.min(state.page,Math.max(1,Math.ceil(state.total/Number(state.settings.pageSize))));const limit=state.settings.listMode==='scroll'?state.page*Number(state.settings.pageSize):Number(state.settings.pageSize),offset=state.settings.listMode==='scroll'?0:(state.page-1)*limit;state.files=searchHits.slice(offset,offset+limit);
    if(result.notice)toast(result.notice);else if(result.total>searchHits.length)toast(t('searchLimited',{shown:formatCount(searchHits.length),total:formatCount(result.total)}));
   }
  }else{
   searchHits=[];const result=await invoke('files',{...args,collection:collection(),page:state.page,pageSize:Number(state.settings.pageSize),sort:state.settings.sort,q:state.searchMode==='titles'?state.query:undefined,provider:state.provider||undefined,...(mode()==='local'&&state.query?{period:state.period,searchId:run.id,searchSession:state.localSearchSession||undefined}:{})});if(request!==listRequest)return;if(localRanked)state.localSearchSession=result.searchSession||null;if(append&&(result.sessionRestarted||Number(result.page||requestedPage)!==requestedPage)){state.page=1;state.files=[];return loadFiles();}state.files=append?[...previousFiles,...(result.files||[])]:result.files||[];state.total=result.total||0;const returnedPage=Math.max(1,Number(result.page)||state.page),lastPage=Math.max(1,Math.ceil(state.total/Number(state.settings.pageSize)));if(!append&&returnedPage>lastPage){state.page=lastPage;return loadFiles();}state.page=Math.min(returnedPage,lastPage);
  }
  if(state.query&&state.searchMode!=='titles')refreshSearchVisibility(state.files,args,request);
  state.loading=false;state.searchIncomplete=false;renderSearchProgress();renderList();if(!state.thread)renderWelcome();setStatus(t('ready'));
 }catch(error){
  if(request!==listRequest)return;state.loading=false;renderSearchProgress();
  if(pagedServer){if(previous){state.files=previous.files;state.page=previous.page;state.total=previous.total;state.totalKnown=previous.totalKnown;state.hasMore=previous.hasMore;}else{state.files=[];state.page=1;state.total=0;state.totalKnown=false;}state.searchError=true;state.failedPage=requestedPage;}
  if(localRanked&&run.partial){state.files=run.results;state.total=run.results.length;state.searchIncomplete=true;state.searchError=true;}
  renderList();if(error?.name==='AbortError'||/cancelled|canceled|aborted/i.test(error?.message||''))setStatus(t(state.searchIncomplete?'searchIncomplete':'ready'));else showError(error);
 }
}

async function switchMode(next){
 if(next===mode())return;void invoke('operation.cancel',{scope:'search'}).catch(()=>{});const transition=++modeTransition;clearTimeout(searchTimer);flushPosition();modeStates[mode()]={query:state.query,page:state.page};++listRequest;++threadRequest;threadLoading=false;++collectionsRequest;
 state.settings.mode=next;state.thread=null;state.threadKey='';state.threadRef=null;state.resourceImageContext=null;state.files=[];state.collections=[];state.total=0;state.query=modeStates[next].query;state.page=modeStates[next].page;resetLocalSearch();syncSourceSwitch(next);
 const saved=await invoke('settings.save',{values:{mode:next}});if(transition!==modeTransition)return;state.settings=saved;t=translator(state.settings.language);applyTheme();
 restoreSearchPreferences();renderShell({preserveHeader:true});await loadCollections();
}
async function openThread(item,targetTurn){
 tts.stop(true);
 const request=++threadRequest;threadLoading=true;reader?.setWelcome(false);flushPosition();setStatus(t('loading'));const ref=refFor(item);
 try{const result=await invoke('thread',ref);if(request!==threadRequest)return;threadLoading=false;state.thread=result;state.threadListDate=[item.lastTurnAt,item.updatedAt,item.updated_at,item.date].find(value=>value!==undefined&&value!==null&&value!=='')??'';state.threadRef={...ref,...refFor(result)};state.resourceImageContext={ref:Object.freeze(Object.fromEntries(Object.entries(ref).filter(([,value])=>value!==undefined))),tokenPromise:null};state.threadKey=keyFor(state.threadRef);thoughtsView.remember(state.threadKey,result);threadRecords.set(state.threadKey,{title:result.title,ref:{...state.threadRef}});renderThreadHeader();renderList();await showCurrentThread(openedSearchTarget(targetTurn,result));if(request===threadRequest)setStatus(t('ready'));}
 catch(error){if(request===threadRequest){threadLoading=false;if(!state.thread)renderWelcome();showError(error);}}
}
function closeThread(){
 tts.stop(true);
 ++threadRequest;threadLoading=false;
 // Reader detach captures the current anchor before its rendered nodes disappear.
 reader?.clear();flushPosition();
 state.thread=null;state.threadRef=null;state.threadKey='';state.resourceImageContext=null;savedFind='';findDirection=1;findResult={current:0,total:0};
 const input=$('#readerFindInput');if(input)input.value='';
 if($('#readerFindClear'))$('#readerFindClear').hidden=true;
 if($('#findCount'))$('#findCount').textContent='';
 renderThreadHeader();
 const list=$('#conversationList'),scroll=list?.scrollTop||0;renderList();if(list)list.scrollTop=scroll;
 renderWelcome();setStatus(t('ready'));
 $('#readerHost .welcome h1')?.focus({preventScroll:true});
}
const threadRecords=new Map();
let pendingPosition=null,positionWriteErrorShown=false;
const failedPositionWrites=new Map();
function savePosition(position,originatingKey){const key=originatingKey||state.threadKey;if(!key||!position)return;if(pendingPosition&&pendingPosition.key!==key)flushPosition();const info=threadRecords.get(key)||state.reading.positions[key]||{};let ref=info.ref;try{ref||=JSON.parse(key);}catch{}pendingPosition={key,position:{...position,title:info.title||(key===state.threadKey?state.thread?.title:''),ref}};clearTimeout(positionTimer);positionTimer=setTimeout(flushPosition,400);}
function flushPosition(){
 clearTimeout(positionTimer);const writes=new Map(failedPositionWrites);failedPositionWrites.clear();if(pendingPosition){writes.set(pendingPosition.key,pendingPosition);pendingPosition=null;}
 for(const [key,save] of writes){state.reading.positions[key]=save.position;invoke('reading.save',save).then(r=>{state.reading=normalizeReading(r);if(positionWriteErrorShown&&!failedPositionWrites.size){positionWriteErrorShown=false;setStatus(t('saved'));}}).catch(error=>{if(!failedPositionWrites.has(key))failedPositionWrites.set(key,save);setStatus(t('readingSaveFailed'));if(!positionWriteErrorShown){toast(`${t('readingSaveFailed')} ${error.message||error}`,true);positionWriteErrorShown=true;}});}
}
async function saveBookmark(bookmark){const key=bookmark.key||state.threadKey;if(!key)return;const info=threadRecords.get(key)||{title:state.thread?.title,ref:state.threadRef};const existing=state.reading.bookmarks.find(b=>b.key===key&&b.turnIndex===bookmark.turnIndex&&b.role===bookmark.role);state.reading=normalizeReading(await invoke('reading.save',bookmark.remove||existing?{key,removeBookmark:{turnIndex:bookmark.turnIndex,role:bookmark.role}}:{key,bookmark:{...bookmark,title:info.title,ref:{...info.ref}}}));toast(t(bookmark.remove||existing?'bookmarkRemoved':'bookmarkSaved'));}
async function updateSearch(){clearTimeout(searchTimer);const query=$('#archiveSearch')?.value.trim()||'',request=++listRequest;resetLocalSearch();state.files=[];state.total=0;state.query=query;state.page=1;state.loading=true;renderList();await invoke('operation.cancel',{scope:'search'}).catch(()=>{});if(request!==listRequest)return;resetServerSearch();resetLocalSearch();state.query=query;state.page=1;const clear=$('.clear-search');if(clear)clear.hidden=!state.query;renderSearchSummary();return loadFiles();}

const modalParents=[];
function suspendModal(){if(!['settings','search-options'].includes(modalKind)||!$('#modalRoot').firstChild)return;const active=document.activeElement,content=document.createDocumentFragment();while($('#modalRoot').firstChild)content.append($('#modalRoot').firstChild);modalParents.push({content,kind:modalKind,focus:modalLastFocus,active,settingsTab});}
function modal(title,body,footer='',kind='',small=false){restoreAppearancePreview();const origin=document.activeElement;suspendModal();modalLastFocus=origin;modalKind=kind;$('#modalRoot').innerHTML=`<div class="modal-overlay"><section class="modal ${small?'small':''}" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><header class="modal-header"><h2 id="modalTitle">${esc(title)}</h2>${iconButton('modal-close',t(modalParents.length?'back':'close'),modalParents.length?'left':'close')}</header><div class="modal-body">${body}</div>${footer?`<footer class="modal-footer">${footer}</footer>`:''}</section></div>`;queueMicrotask(()=>$('.modal input:not([type="checkbox"]), .modal select, .modal-body button, .modal-header button')?.focus());}
function closeModal({all=false}={}){const closingKind=modalKind;if(modalKind==='settings')tts.cancelSettings();restoreAppearancePreview();$('#modalRoot').replaceChildren();if(all)modalParents.length=0;const parent=modalParents.pop();if(parent){$('#modalRoot').append(parent.content);modalKind=parent.kind;modalLastFocus=parent.focus;settingsTab=parent.settingsTab;if(modalKind==='settings'){previewAppearance();renderOperation();if(closingKind==='dedup-review')safe(refreshManager);}queueMicrotask(()=>{if(parent.active?.isConnected)parent.active.focus();else $('.modal-header button')?.focus();});return;}modalKind='';modalLastFocus?.focus?.();}

async function showImport(){const localCollections=(await invoke('manager.status')).collections||[];modal(t('importTitle'),`<p>${esc(t('importHelp'))}</p><div class="field"><label for="importCollection">${esc(t('collectionName'))}</label><input id="importCollection" list="importDestinations" placeholder="${esc(t('collectionNameHint'))}"><datalist id="importDestinations">${localCollections.map(c=>option(c.name,c.name)).join('')}</datalist></div><div class="button-row">${button('pick-import-files',t('importFiles'),'file','primary')}${button('pick-import-folder',t('importFolder'),'folder','secondary')}</div><div class="info-box">${esc(t('importFormats'))}</div>`,button('modal-close',t('close'),'','secondary'),'import',true);}
async function pickImport(kind){if(state.operation)return toast(t('operationRunning'),true);const collectionName=$('#importCollection')?.value.trim()||undefined;const picked=await invoke('import.pick',{kind});if(picked.notice)toast(picked.notice);if(!picked.paths?.length)return;closeModal();await runOperation('import',t('importing'),()=>invoke('import.paths',{paths:picked.paths,collection:collectionName}));}
async function runOperation(operation,title,task){if(state.operation)return toast(t('operationRunning'),true);operation=({import:'import.paths','server-import':'server.import','semantic-setup':'semantic.setup','semantic-index':'semantic.index'})[operation]||operation;if(operation==='import.paths'||operation==='server.import')flushPosition();state.operation={operation,title,phase:'starting'};renderOperation();try{const result=await task();state.operation=null;renderOperation();if(result&&('imported'in result||'updated'in result)){const errors=Array.isArray(result.errors)?result.errors:result.errors?[result.errors]:[];modal(t('importComplete'),`<p>${esc(result.cancelled?t('importCancelled'):t('importSummary',{imported:result.imported||0,updated:result.updated||0,skipped:result.skipped||0}))}</p>${result.deduplication?.removed?`<p>${esc(dt('summary',{count:formatCount(result.deduplication.removed)}))}</p>`:''}${cleanupReclaimWarning(result)?`<p class="inline-error" role="status">${esc(cleanupReclaimWarning(result))}</p>`:''}${errors.length?`<h3>${esc(t('importErrors'))}</h3><pre class="notice-pre">${esc(errors.map(e=>typeof e==='string'?e:JSON.stringify(e,null,2)).join('\n'))}</pre>`:''}`,button('modal-close',t('done'),'check','primary'),'import-result',true);analytics?.invalidate();if(result.reading)state.reading=normalizeReading(result.reading);if(mode()==='local'){if(result.changed||result.updated>0||result.removedIds?.length)await reconcileManagerReader(result);else await loadCollections();}}else{state.searchStatus=result?.status||await invoke('search.status');toast(t('done'));if(modalKind==='settings')renderSemanticStatus();}return result;}catch(error){state.operation=null;renderOperation();throw error;}}
function renderOperation(){const node=$('#operationBanner');if(!node)return;node.hidden=!state.operation;const modalProgress=$('#modalOperation');if(modalProgress)modalProgress.hidden=!state.operation;if(!state.operation)return;const p=state.operation;const percent=p.total?Math.max(0,Math.min(100,(p.current||0)/p.total*100)):null;node.className='operation-banner';node.innerHTML=`<div class="operation-title"><span>${esc(p.title||p.message||t('loading'))}${p.total?` · ${formatCount(p.current)} / ${formatCount(p.total)}`:''}</span><button type="button" data-action="cancel-operation" ${p.cancelling||p.cancellable===false?'disabled':''}>${esc(t(p.cancelling?'cancelling':'cancelOperation'))}</button></div>${p.message?`<div class="fine">${esc(p.message)}</div>`:''}<div class="progress-track ${percent===null?'indeterminate':''}" role="progressbar" ${percent===null?'':`aria-valuenow="${Math.round(percent)}" aria-valuemin="0" aria-valuemax="100"`} aria-label="${esc(p.title||t('loading'))}"><span style="width:${percent??40}%"></span></div>`;if(modalProgress){modalProgress.className='operation-banner';modalProgress.innerHTML=node.innerHTML;}}
function showTransfer(){transferCollections=[];transferLoadedUrl='';modal(t('transferTitle'),`<p>${esc(t('transferHelp'))}</p><div class="transfer-source"><input id="transferUrl" type="url" value="${esc(state.settings.serverUrl)}" aria-label="${esc(t('serverAddress'))}" spellcheck="false">${button('transfer-load',t('loadCollections'),'refresh','secondary')}</div><div id="transferStatus" class="fine">${esc(t('onlyNonempty'))}</div><div id="transferSelection"></div><div id="transferCollections"></div>`,`${button('modal-close',t('cancel'),'','secondary')}${button('transfer-copy',t('copySelected'),'transfer','primary','id="transferCopy" disabled')}`,'transfer');}
async function loadTransfer(){const url=$('#transferUrl')?.value.trim();if(!url)throw new Error(t('addressRequired'));$('#transferStatus').textContent=t('loading');$('#transferCopy').disabled=true;const reply=await invoke('server.collections',{serverUrl:url});if(modalKind!=='transfer'||canonicalUrl($('#transferUrl').value.trim())!==canonicalUrl(url))return;transferLoadedUrl=canonicalUrl(url);transferCollections=(reply.collections||[]).filter(c=>Number(c.count)>0);$('#transferStatus').textContent=t(transferCollections.length?'onlyNonempty':'noServerCollections');$('#transferSelection').innerHTML=transferCollections.length?`<div class="transfer-selection"><button type="button" data-action="transfer-all">${esc(t('selectAll'))}</button><span id="transferCount">${esc(t('selectedCollections',{count:0}))}</span></div>`:'';$('#transferCollections').innerHTML=transferCollections.length?`<div class="collection-checks">${transferCollections.map((c,index)=>`<label class="collection-check"><input type="checkbox" class="transfer-check" value="${index}"><span>${esc(c.name)}</span><small>${formatCount(c.count)}</small></label>`).join('')}</div>`:'';}
function updateTransferSelection(){const count=$$('.transfer-check:checked').length;$('#transferCopy').disabled=!count;$('#transferCount').textContent=t('selectedCollections',{count});$('[data-action="transfer-all"]').textContent=t(count===transferCollections.length?'selectNone':'selectAll');}
async function copyTransfer(){const serverUrl=$('#transferUrl').value.trim(),collections=$$('.transfer-check:checked').map(input=>transferCollections[Number(input.value)].name);if(!collections.length)return;if(canonicalUrl(serverUrl)!==transferLoadedUrl)throw new Error(t('reloadCollections'));await saveSettings({serverAddresses:[...new Set([serverUrl,...(state.settings.serverAddresses||[])])]});closeModal();await runOperation('server-import',t('copying'),()=>invoke('server.import',{serverUrl,collections}));}
async function rememberServer(serverUrl){return saveSettings({serverUrl,serverAddresses:[...new Set([serverUrl,...(state.settings.serverAddresses||[])])]});}
async function connect(){++threadRequest;threadLoading=false;++listRequest;flushPosition();const url=state.settings.serverUrl;if(!url)throw new Error(t('addressRequired'));await rememberServer(url);if(mode()!=='server')await switchMode('server');else{state.thread=null;state.threadKey='';state.page=1;renderThreadHeader();renderWelcome();await loadCollections();}}

function showServerSearchSetup(){modal(t('serverSearchSetup'),`<p>${esc(t('serverSearchSetupBody'))}</p><p class="fine">${esc(t('serverSearchSetupScope'))}</p>`,`${button('modal-close',t('close'),'','secondary')}${button('open-server-support',t('openServerSupport'),'folder','primary')}`,'server-search-setup',true);}
function showSearchOptions(){const server=mode()==='server';const searchModes=server?['titles','keyword','semantic']:['titles','keyword','exact','fuzzy','semantic','hybrid','ollama'];modal(t('searchOptions'),`<form id="searchOptionsForm"><div class="field"><label for="searchMethod">${esc(t('searchMode'))}</label><div class="search-method-choice">${select('searchMethod',searchModes.map(v=>[v,searchMethodLabel(v),searchMethodHelp(v)]),state.searchMode,`title="${esc(searchMethodHelp())}" aria-describedby="searchOptionHelp"`)}<span class="search-help-wrap"><button type="button" id="searchHelpButton" class="icon-button" title="${esc(searchMethodHelp())}" aria-label="${esc(searchMethodHelp())}" aria-describedby="searchOptionHelp">${icon('info')}</button><span id="searchHelpTooltip" class="hover-help" role="tooltip">${esc(searchMethodHelp())}</span></span></div><p id="searchOptionHelp" class="sr-only">${esc(searchMethodHelp())}</p></div>${server?'':`<div class="field-row"><div class="field"><label for="searchProvider">${esc(t('provider'))}</label>${select('searchProvider',[['',t('allProviders')],...Object.entries({openai:'ChatGPT',anthropic:'Claude',grok:'Grok','google-ai-studio':'Google AI Studio',openrouter:'OpenRouter','lm-studio':'LM Studio',venice:'VeniceAI',gemini:'Gemini',meta:'MetaAI'})],state.provider)}</div><div class="field"><label for="searchRole">${esc(t('role'))}</label>${select('searchRole',[['',t('allRoles')],['user',t('user')],['ai',t('assistant')],['thinking',t('thinking')]],state.role,state.searchMode==='titles'?'disabled':'')}</div></div><div class="field"><label for="searchPeriod">${esc(t('searchPeriod'))}</label>${select('searchPeriod',SEARCH_PERIODS.map(value=>[value,t('searchPeriod_'+value)]),state.period,'aria-describedby="searchPeriodHelp"')}<p class="fine" id="searchPeriodHelp">${esc(t('searchPeriodHelp'))}</p></div><div class="search-model-settings"><button type="button" data-action="search-settings">${esc(t('searchSettings'))}${icon('right')}</button></div>`}</form>`,`${button('modal-close',t('cancel'),'','secondary')}${button('search-save',t('searchSave'),'check','secondary')}${button('search-apply',t('search'),'search','primary')}`,'search-options',true);}
async function applySearchOptions(runSearch=true){const source=mode(),draft={mode:$('#searchMethod').value,provider:$('#searchProvider')?.value||'',role:$('#searchRole')?.value||'',...(source==='local'?{period:$('#searchPeriod').value}:{})};await saveSettings({searchPreferences:{...state.settings.searchPreferences,[source]:draft}});restoreSearchPreferences();closeModal();renderSearchSummary();if(runSearch){state.page=1;await updateSearch();}else toast(t('saved'));}

function waveBackgroundSetting(checked){return `<label class="wave-background-setting" for="prefWaveVideoBackground"><span class="wave-background-copy"><span class="wave-background-title" id="waveBackgroundTitle">${esc(t('waveVideoBackground'))}</span><span class="wave-background-description" id="waveBackgroundDescription">${esc(t('waveVideoBackgroundHelp'))}</span></span><span class="wave-background-switch-wrap"><input id="prefWaveVideoBackground" class="wave-background-switch" type="checkbox" role="switch" aria-labelledby="waveBackgroundTitle" aria-describedby="waveBackgroundDescription" ${checked?'checked':''}><span class="wave-background-switch-track" aria-hidden="true"><span class="wave-background-switch-thumb"></span></span></span></label>`;}
function welcomeVideoSettings(settings){
 const row=(id,label,help,checked)=>`<label class="welcome-video-setting" for="${id}"><span class="welcome-video-copy"><span id="${id}Label">${esc(t(label))}</span><span id="${id}Help" class="fine">${esc(t(help))}</span></span><span class="wave-background-switch-wrap"><input id="${id}" class="wave-background-switch" type="checkbox" role="switch" aria-labelledby="${id}Label" aria-describedby="${id}Help" ${checked?'checked':''}><span class="wave-background-switch-track" aria-hidden="true"><span class="wave-background-switch-thumb"></span></span></span></label>`;
 return `<div id="welcomeVideoOptions" class="welcome-video-options" ${settings.waveVideoBackground?'':'hidden'}>${row('prefWaveVideoWelcome','waveVideoWelcome','waveVideoWelcomeHelp',settings.waveVideoWelcome)}<div id="holidayVideoOption" ${settings.waveVideoWelcome?'':'hidden'}>${row('prefHolidayVideoWelcome','holidayVideoWelcome','holidayVideoWelcomeHelp',settings.holidayVideoWelcome)}</div></div>`;
}
function syncWelcomeVideoOptions(){
 const enabled=$('#prefWaveVideoBackground')?.checked===true;
 if($('#welcomeVideoOptions'))$('#welcomeVideoOptions').hidden=!enabled;
 if($('#holidayVideoOption'))$('#holidayVideoOption').hidden=!(enabled&&$('#prefWaveVideoWelcome')?.checked);
}
// Appearance drafts are visual only. Persisting still goes through settings.save;
// cancel, modal replacement and failed writes restore the committed settings.
function restoreAppearancePreview(){if(modalKind!=='settings')return;applyTheme();reader?.setSettings(state.settings);}
function previewAppearance(){
 if(modalKind!=='settings'||!$('#prefWaveVideoBackground'))return;
 const draft={...state.settings,theme:$('#prefTheme').value,uiPalette:$('#prefUiPalette').value,codeTheme:$('#prefCodeTheme').value,sourceSwitchWidth:$('#prefSourceSwitchWidth').value,fontSize:$('#prefFont').value,highContrast:$('#prefContrast').checked,animations:$('#prefAnimations').checked,analyticsStyledBars:$('#prefAnalyticsStyledBars').checked,waveVideoBackground:$('#prefWaveVideoBackground').checked,waveVideoWelcome:$('#prefWaveVideoWelcome').checked,holidayVideoWelcome:$('#prefHolidayVideoWelcome').checked,promptExpandStyle:$('#prefPromptExpandStyle').value,remoteImages:$('#prefRemoteImages').value};
 syncWelcomeVideoOptions();applyAppearance(draft);reader?.setSettings(draft);
}

function settingsField(id,label,body,help=''){return `<div class="field"><label for="${id}">${esc(t(label))}</label>${body}${help?`<span class="fine">${esc(t(help))}</span>`:''}</div>`;}
function appearanceChoice(id,label,prefix,catalog,selected){const chosen=selected||'default',helpId=id+'Description';return `<div class="field appearance-choice"><label for="${id}">${esc(t(label))}</label>${select(id,catalog.map(item=>[item.id,t(prefix+'_'+item.id),t(prefix+'Description_'+item.id)]),chosen,`aria-describedby="${helpId}" title="${esc(t(prefix+'Description_'+chosen))}"`)}<span id="${helpId}" class="fine">${esc(t(prefix+'Description_'+chosen))}</span></div>`;}
function settingsCheck(id,label,help,checked){return `<label class="check-field"><input id="${id}" type="checkbox" ${checked?'checked':''}><span>${esc(t(label))}${help?`<span class="fine">${esc(t(help))}</span>`:''}</span></label>`;}
// Local manager state never shares reader filters, selections or Server references.
const manager={status:null,files:[],total:0,page:1,pageSize:20,query:'',provider:'',collectionId:'',collectionQuery:'',selected:new Set(),selectedCollections:new Set(),allMatching:false,view:'collections',overviewOpen:false,dialog:null,error:'',loading:false,request:0,compressionChoice:null};
// Image cache controls save independently of the Settings form's appearance draft.
const resourcesManager={status:null,conversations:[],busy:false,error:'',notice:'',request:0};
const managerCount=()=>manager.allMatching?manager.total:manager.selected.size;
const managerSelection=()=>manager.allMatching?{selection:{allMatching:true,collectionId:manager.collectionId,query:manager.query,provider:manager.provider}}:{ids:[...manager.selected]};
const managerCollection=id=>manager.status?.collections?.find(c=>String(c.id)===String(id));
const managerTitle=operation=>t(({create:'managerCreate',rename:'managerRename',move:'managerMove',copy:'managerCopy',merge:'managerMerge',deleteConversations:'managerDeleteSelected',deleteCollection:'managerDeleteCollection',clear:'managerClear',restore:'managerRestore',clearIndex:'managerClearIndex',cleanup:'managerCleanup'})[operation]||'databaseManager');
function bytesLabel(value){if(value==null)return '—';const n=Math.max(0,Number(value)||0),units=['B','KiB','MiB','GiB','TiB'];let i=n?Math.min(4,Math.floor(Math.log(n)/Math.log(1024))):0;return new Intl.NumberFormat(localeCode(state.settings.language),{maximumFractionDigits:i?1:0}).format(n/1024**i)+' '+units[i];}
function compressionLabel(profile){return profile==='7z'?t('storageHigh'):profile==='zip6'?t('storageFaster'):t('unknown');}
function managerStats(){const s=manager.status?.storage||{},collections=manager.status?.collections||[],count=collections.reduce((n,c)=>n+Number(c.count||0),0);return `<details class="manager-overview" ${manager.overviewOpen?'open':''}><summary>${esc(t('managerOverviewSummary',{collections:formatCount(collections.length),conversations:formatCount(count),size:bytesLabel(s.activeCompressedBytes??s.compressedBytes)}))}</summary><dl class="manager-stats">${[['collections',formatCount(collections.length)],['conversations',formatCount(count)],['storageActiveCompressed',bytesLabel(s.activeCompressedBytes??s.compressedBytes)],['storageTotalStored',bytesLabel(s.persistentBytes??s.compressedBytes)],['managerTemporary',bytesLabel(s.temporaryBytes)],['storageCatalog',bytesLabel(s.catalogBytes??s.logicalBytes)],['storageCache',bytesLabel(s.cacheBytes)],['storagePendingCleanup',bytesLabel(s.pendingCleanupBytes??0)],['managerRecovery',bytesLabel(s.recoveryBytes)]].map(([label,value])=>`<div><dt>${esc(t(label))}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></details>`;}
function renderManager(){
 const host=$('#managerRoot');if(!host)return;
 const resources=manager.view==='resources',busy=manager.loading||resourcesManager.busy||!!state.operation;
 const tabs=[['collections','collections'],['conversations','conversations'],['storage','managerStorage'],['resources','resourcesCache'],['deduplication','deduplication']];
 const navigation=`<nav class="manager-tabs" aria-label="${esc(t('databaseManager'))}">${tabs.map(([key,label])=>button('manager-view',key==='deduplication'?dt('title'):t(label),null,'',`data-view="${key}" aria-pressed="${manager.view===key}"`)).join('')}</nav>`;
 const content=manager.dialog?managerDialogMarkup():navigation+(resources?managerResourcesMarkup():manager.status?.recoveryMode?managerRecoveryMarkup():manager.view==='collections'?managerCollectionsMarkup():manager.view==='conversations'?managerFilesMarkup():manager.view==='deduplication'?managerDeduplicationMarkup():managerStorageMarkup());
 host.innerHTML=`<div class="manager-heading"><div><h3>${esc(t('databaseManager'))}</h3><p class="fine">${esc(t(resources?'resourcesCacheScope':'managerLocalScope'))}</p></div>${iconButton('manager-refresh',t('refresh'),'refresh',busy?'disabled':'')}</div>${manager.status&&!manager.status.recoveryMode&&!manager.dialog&&!resources?managerStats():''}<div id="managerFeedback" role="status" class="${manager.error?'inline-error':'fine'}">${esc(resources?'':manager.error||(!manager.status?t('loading'):''))}${manager.error&&!resources?button('manager-refresh',t('retry'),'refresh'):''}</div><fieldset class="manager-fieldset" ${busy&&manager.view!=='deduplication'?'disabled':''}>${content}</fieldset>`;
 // The review opener remains usable while its operation runs. Other manager
 // controls retain their existing busy lock, including the settings toggle.
 if(busy&&manager.view==='deduplication')for(const control of host.querySelectorAll('.manager-fieldset button,.manager-fieldset input,.manager-fieldset select'))if(control.dataset.action!=='dedup-review')control.disabled=true;
}
const resourcesNotice=status=>status?.notice==='cache-corrupt'?t('resourcesCacheCorrupt'):status?.notice==='cache-unavailable'?t('resourcesCacheUnavailable'):status?.limitReached||status?.notice==='limit-reached'?t('resourcesCacheLimit',{size:bytesLabel(status.maxBytes)}):status?.notice||'';
const dt=(key,values={})=>deduplicationText(state.settings.language,key,values);
function cleanupReclaimWarning(result){return result?.cleanupPending||result?.cleanupError?[dt('reclaimPending'),result.cleanupError].filter(Boolean).join(' '):'';}
const dedupReview={collectionId:'',deletePromptOnly:false,preview:null,selected:new Set(),page:1,pageSize:25,busy:false,applying:false,error:'',notice:'',progress:null,request:0};
let dedupSettingsBusy=false,dedupEnablePending=false;
function managerDeduplicationMarkup(){
 const settings=manager.status?.deduplication||{};
 return `<section class="deduplication-settings"><h3>${esc(dt('title'))}</h3><div class="status-card"><h3>${esc(dt('automatic'))}</h3><p class="fine">${esc(dt('automaticHelp'))}</p><p class="fine">${esc(dt('boundaries'))}</p><p class="fine">${esc(dt('venice'))}</p><p class="fine">${esc(dt('grok'))}</p></div><label class="check-field"><input type="checkbox" id="dedupOtherAutomatic" ${settings.deleteOtherPromptOnlyAutomatically?'checked':''} ${dedupSettingsBusy?'disabled':''}><span>${esc(dt('otherAuto'))}<span class="fine">${esc(dt('otherHelp'))}</span></span></label><div class="settings-section"><h3>${esc(dt('review'))}</h3><p class="fine">${esc(dt('reviewHelp'))}</p>${button('dedup-review',dt('review'),'search','secondary')}</div></section>`;
}
async function saveDedupPreference(enabled,confirmed=false){
 if(dedupSettingsBusy)return;dedupSettingsBusy=true;renderManager();
 try{const settings=await invoke('manager.dedup.settings',{deleteOtherPromptOnlyAutomatically:enabled,confirmed});if(manager.status)manager.status.deduplication=settings;toast(dt('saved'));}
 finally{dedupSettingsBusy=false;renderManager();}
}
function confirmDedupAutomatic(){
 dedupEnablePending=true;renderManager();
 modal(dt('enableTitle'),`<p>${esc(dt('enableHelp'))}</p><div class="info-box">${esc(dt('otherHelp'))}</div>`,`${button('modal-close',t('cancel'),'','secondary')}${button('dedup-enable-confirm',dt('enable'),'check','danger')}`,'dedup-enable',true);
}
function showDedupReview(){
 // Opening a view is independent of starting a mutation. Keep the current scan,
 // completed results, selection and collection filter when returning to it.
 if(modalKind==='dedup-review')return renderDedupReview();
 modal(dt('reviewTitle'),'','','dedup-review');$('.modal')?.classList.add('dedup-review-window');renderDedupReview();
}
function dedupReason(reason){return dt(({'same-id':'identity','same-identity':'identity',identity:'identity','stored-history':'history',identical:'exact',shorter:'prefix',duplicate:'exact',exact:'exact','exact-duplicate':'exact',prefix:'prefix','shorter-prefix':'prefix',superseded:'superseded','grok-superseded':'superseded','prompt-only':'promptOnly',promptOnly:'promptOnly','grok-prompt-only':'promptOnly'})[reason]||reason);}
function dedupSpaceMarkup(space){
 if(!space||!Number.isSafeInteger(space.expandedDatabaseBytes)||space.expandedDatabaseBytes<0)return '';
 const available=(space.checks||[]).map(check=>check.freeBytes).filter(bytes=>Number.isSafeInteger(bytes)&&bytes>=0);
 return `<dl class="dedup-space" aria-label="${esc(dt('spaceTitle'))}" title="${esc(dt('spaceHelp'))}"><div><dt>${esc(dt('spaceExpanded'))}</dt><dd>${esc(bytesLabel(space.expandedDatabaseBytes))}</dd></div>${available.length?`<div><dt>${esc(dt('spaceFree'))}</dt><dd>${esc(bytesLabel(Math.min(...available)))}</dd></div>`:''}</dl>`;
}
function renderDedupReview(){
 if(modalKind!=='dedup-review')return;
 const r=dedupReview,entries=r.preview?.entries||[],pages=Math.max(1,Math.ceil(entries.length/r.pageSize));r.page=Math.min(pages,Math.max(1,r.page));
 const page=entries.slice((r.page-1)*r.pageSize,r.page*r.pageSize),previewOnly=manager.status?.storage?.preview===true;
 const disabled=r.busy||r.applying||!!state.operation,summary=(r.error?[r.notice,r.error].filter(Boolean).join(' '):r.notice)||((r.busy||r.applying)?dt(r.applying?'applying':'scanning'):r.preview?entries.length?dt('found',{count:formatCount(entries.length),selected:formatCount(r.selected.size)}):dt('none'):previewOnly?t('desktopOnly'):dt('ready'));
 $('.dedup-review-window .modal-body').innerHTML=`<div class="dedup-review-controls"><div class="field"><label for="dedupReviewCollection">${esc(dt('collection'))}</label>${select('dedupReviewCollection',[['',dt('all')],...(manager.status?.collections||[]).map(c=>[c.id,c.name])],r.collectionId,disabled?'disabled':'')}</div>${button('dedup-scan',dt('scan'),'search','primary',disabled||previewOnly?'disabled':'')}<label class="check-field"><input type="checkbox" id="dedupReviewOther" aria-describedby="dedupReviewOtherHelp" ${r.deletePromptOnly?'checked':''} ${disabled?'disabled':''}><span>${esc(dt('includeOther'))}<span class="fine" id="dedupReviewOtherHelp">${esc(dt('includeOtherHelp'))}</span></span></label></div><div id="modalOperation" hidden></div><p class="dedup-summary ${r.error?'dedup-review-error':''}" role="status">${esc(summary)}</p>${dedupSpaceMarkup(r.preview?.space)}${entries.length?`<div class="dedup-selection">${button('dedup-select-all',t('selectAll'),null,'',disabled?'disabled':'')}${button('dedup-select-none',t('selectNone'),null,'',disabled?'disabled':'')}</div>`:''}<div class="dedup-review-list">${page.length?page.map((entry,index)=>`<article class="dedup-review-entry"><input type="checkbox" id="dedupCandidate${index}" data-dedup-id="${esc(entry.id)}" ${r.selected.has(entry.id)?'checked':''} ${disabled?'disabled':''} aria-label="${esc(`${dt(entry.historyOnly?'history':'remove')}: ${entry.title||t('untitled')}`)}"><div><label for="dedupCandidate${index}"><strong>${esc(entry.title||t('untitled'))}</strong></label><small>${esc(entry.collection||'')} · ${esc(entry.provider||'')} ${entry.model?'· '+esc(entry.model):''}</small><small>${esc(dedupReason(entry.reason))}</small><div class="dedup-review-comparison ${entry.historyOnly?'dedup-history-repair':''}">${entry.historyOnly?`<div><b>${esc(dt('history'))}</b><p>${esc(dt('historyHelp'))}</p></div>`:`<div><b>${esc(dt('remove'))} · ${esc(dt('messages',{count:formatCount(entry.turnCount||0)}))}</b><small>${esc(entry.sourceFile||entry.id)}</small>${entry.snippet?`<p>${esc(entry.snippet)}</p>`:''}</div>${entry.keepId?`<div><b>${esc(dt('keep'))} · ${esc(dt('messages',{count:formatCount(entry.keepTurnCount||0)}))}</b><strong>${esc(entry.keepTitle||entry.title||t('untitled'))}</strong><small>${esc(entry.keepSourceFile||entry.keepId)}</small>${entry.keepSnippet?`<p>${esc(entry.keepSnippet)}</p>`:''}</div>`:''}`}</div></div></article>`).join(''):`<div class="dedup-review-empty">${esc(r.busy?dt('pending'):r.applying?dt('applying'):r.preview?dt('none'):previewOnly?t('desktopOnly'):dt('ready'))}</div>`}</div>${entries.length?`<div class="manager-pagination"><span>${formatCount(r.page)} / ${formatCount(pages)}</span><div>${iconButton('dedup-prev',t('previous'),'left',disabled||r.page<=1?'disabled':'')}${iconButton('dedup-next',t('next'),'right',disabled||r.page>=pages?'disabled':'')}</div></div>`:''}<p class="dedup-preserve">${esc(dt('preserve'))}</p>`;
 let footer=$('.dedup-review-window .modal-footer');if(!footer){footer=document.createElement('footer');footer.className='modal-footer';$('.dedup-review-window').append(footer);}
 footer.innerHTML=`${button('modal-close',t('back'),'left','secondary')}${button('dedup-apply',dt('apply',{count:formatCount(r.selected.size)}),'check','primary',disabled||!r.preview||!r.selected.size?'disabled':'')}`;
 renderOperation();
}
function dedupCancelled(error){return error?.name==='AbortError'||state.operation?.cancelling||/\bcancel(?:led|ed)\b/i.test(error?.message||'');}
function reconcileDedupReviewRevision(revision){
 const r=dedupReview;if(r.busy||r.applying||!r.preview||!Number.isSafeInteger(revision)||r.preview.revision===revision)return;
 r.preview=null;r.selected.clear();r.page=1;r.notice=dt('stale');r.error='';renderDedupReview();
}
async function scanDeduplication(){
 const r=dedupReview;if(state.operation||r.busy)return;r.busy=true;r.error='';r.notice='';r.preview=null;r.selected.clear();const request=++r.request;
 const args={...(r.collectionId?{collectionIds:[r.collectionId]}:{}),deletePromptOnly:r.deletePromptOnly};
 const total=(manager.status?.collections||[]).filter(c=>!r.collectionId||c.id===r.collectionId).reduce((count,c)=>count+Number(c.count||0),0);
 r.progress={operation:'manager.dedup.preview',title:dt('scanning'),phase:'starting',current:0,total};
 state.operation={...r.progress};renderOperation();renderDedupReview();
 try{
   const preview=await invoke('manager.dedup.preview',args);
   if(request===r.request){
     if(preview?.cancelled)r.notice=dt('cancelled');
     else{r.preview={...preview,args};r.selected=new Set((preview.entries||[]).map(entry=>entry.id));r.page=1;}
   }
 }catch(error){if(request===r.request){if(dedupCancelled(error))r.notice=dt('cancelled');else r.error=error.message||String(error);}}
 finally{
   if(state.operation?.operation==='manager.dedup.preview')state.operation=null;
   renderOperation();if(request===r.request){r.busy=false;renderDedupReview();renderManager();}
 }
}
async function applyDeduplication(){
 const r=dedupReview;if(state.operation||!r.preview||!r.selected.size)return;
 r.applying=true;r.error='';r.notice='';r.progress={operation:'manager.dedup.apply',title:dt('applying'),phase:'starting',current:0,total:r.selected.size,cancellable:true};state.operation={...r.progress};renderOperation();renderDedupReview();
 try{
   flushPosition();const result=await invoke('manager.dedup.apply',{...r.preview.args,expectedRevision:r.preview.revision,ids:[...r.selected]});
   if(result?.cancelled){r.notice=dt('applyCancelled');return;}
   await reconcileManagerReader(result);r.preview=null;r.selected.clear();
   manager.status=await invoke('manager.status');
   r.error=cleanupReclaimWarning(result);r.notice=dt(r.error?'committed':'complete',{count:formatCount(result.removedIds?.length||0)})+(result.historyCleaned?' '+dt('historyComplete',{count:formatCount(result.historyCleaned)}):'');
   toast([r.notice,r.error].filter(Boolean).join(' '),!!r.error);
 }catch(error){r.preview=null;r.selected.clear();if(dedupCancelled(error))r.notice=dt('applyCancelled');else r.error=error.message||String(error);}
 finally{r.applying=false;if(state.operation?.operation==='manager.dedup.apply')state.operation=null;renderOperation();renderDedupReview();renderManager();}
}
function invalidateDedupReview(){dedupReview.preview=null;dedupReview.selected.clear();dedupReview.error='';dedupReview.notice='';dedupReview.progress=null;dedupReview.page=1;renderDedupReview();}
const dedupActions={
 'dedup-review':showDedupReview,'dedup-scan':scanDeduplication,'dedup-apply':applyDeduplication,
 'dedup-enable-confirm':async()=>{if(!dedupEnablePending||modalKind!=='dedup-enable')return;dedupEnablePending=false;const control=$('[data-action="dedup-enable-confirm"]');if(control)control.disabled=true;try{await saveDedupPreference(true,true);closeModal();renderManager();}catch(error){if(control?.isConnected)control.disabled=false;throw error;}},
 'dedup-select-all':()=>{dedupReview.selected=new Set((dedupReview.preview?.entries||[]).map(entry=>entry.id));renderDedupReview();},
 'dedup-select-none':()=>{dedupReview.selected.clear();renderDedupReview();},
 'dedup-prev':()=>{dedupReview.page--;renderDedupReview();},'dedup-next':()=>{dedupReview.page++;renderDedupReview();}
};

function managerResourcesMarkup(){
 const {status,conversations,busy,error,notice}=resourcesManager;
 return `<section class="resources-cache" aria-labelledby="resourcesCacheTitle" aria-busy="${busy}"><h3 id="resourcesCacheTitle" tabindex="-1">${esc(t('resourcesCache'))}</h3><label class="check-field resources-cache-switch"><input id="resourcesCacheEnabled" type="checkbox" ${status?.enabled?'checked':''} ${!status?'disabled':''} aria-describedby="resourcesCacheHelp"><span>${esc(t('resourcesCacheEnable'))}</span></label><p id="resourcesCacheHelp" class="fine">${esc(t('resourcesCacheHelp'))}</p><p class="fine">${esc(t('resourcesCacheStorageHelp'))}</p><div id="resourcesCacheFeedback" role="status" class="${error?'inline-error':'fine'}">${esc(error||notice||(!status?t('loading'):''))}${error?button('resources-refresh',t('retry'),'refresh','secondary'):''}</div>${status?`<dl class="manager-stats resources-cache-stats">${[['resourcesCacheItems',formatCount(status.itemCount)],['resourcesCacheDisk',bytesLabel(status.byteSize)],['resourcesCacheConversations',formatCount(conversations.length)]].map(([label,value])=>`<div><dt>${esc(t(label))}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><div class="resources-cache-list">${conversations.length?conversations.map(entry=>`<article class="resources-cache-entry"><div><strong>${esc(entry.title||t('untitled'))}</strong><small>${esc(t(entry.mode==='server'?'server':'local'))}${entry.source?' · '+esc(entry.source):''}</small><small>${esc(t('resourcesCacheItemCount',{count:formatCount(entry.itemCount)}))} · ${esc(bytesLabel(entry.byteSize))}</small></div>${button('resources-delete',t('resourcesCacheDelete'),'trash','secondary',`data-cache-key="${esc(entry.key)}"`)}</article>`).join(''):`<p class="manager-empty">${esc(t('resourcesCacheEmpty'))}</p>`}</div><div class="manager-toolbar">${button('resources-clear-all',t('resourcesCacheClearAll'),'trash','secondary',Number(status.itemCount)>0||status.notice==='cache-corrupt'?'':'disabled')}</div>`:''}</section>`;
}
async function refreshResources(){
 if(resourcesManager.busy)return;const request=++resourcesManager.request;resourcesManager.busy=true;resourcesManager.error='';resourcesManager.notice='';renderManager();
 try{const list=await invoke('resources.list');if(request!==resourcesManager.request)return;applyResourcesStatus(list);resourcesManager.conversations=Array.isArray(list.conversations)?list.conversations:[];resourcesManager.notice=resourcesNotice(list);}
 catch(error){if(request===resourcesManager.request)resourcesManager.error=error.message||String(error);}
 finally{if(request===resourcesManager.request){resourcesManager.busy=false;renderManager();}}
}
async function updateResources(action,args){
 if(resourcesManager.busy||state.operation)return;resourcesManager.busy=true;resourcesManager.error='';resourcesManager.notice='';renderManager();
 try{const status=await invoke(action,args);applyResourcesStatus(status);const list=await invoke('resources.list');applyResourcesStatus(list);resourcesManager.conversations=Array.isArray(list.conversations)?list.conversations:[];resourcesManager.notice=resourcesNotice(list)||t('resourcesCacheUpdated');manager.dialog=null;}
 catch(error){resourcesManager.error=error.message||String(error);}
 finally{resourcesManager.busy=false;renderManager();const target=action==='resources.settings'?'#resourcesCacheEnabled':manager.dialog?'[data-action="resources-confirm"]':'#resourcesCacheTitle';queueMicrotask(()=>$(target)?.focus({preventScroll:true}));}
}
function confirmResourceClear(key){
 if(resourcesManager.busy||state.operation)return;
 const entry=key?resourcesManager.conversations.find(item=>item.key===key):null;if(key&&!entry)return;
 manager.dialog={stage:'resources-confirm',operation:key?'resourcesClearConversation':'resourcesClearAll',name:entry?.title||'',args:key?{conversationKey:key}:{all:true}};renderManager();
 queueMicrotask(()=>$('#resourcesCacheConfirmTitle')?.focus());
}
function resourceConfirmationMarkup(dialog){
 const all=dialog.operation==='resourcesClearAll';
 return `<section class="manager-dialog resources-cache-confirm" aria-labelledby="resourcesCacheConfirmTitle"><h3 id="resourcesCacheConfirmTitle" tabindex="-1">${esc(t(all?'resourcesCacheClearAll':'resourcesCacheDelete'))}</h3><p>${esc(t(all?'resourcesCacheClearAllConfirm':'resourcesCacheDeleteConfirm'))}</p>${dialog.name?`<p class="manager-target-name">${esc(dialog.name)}</p>`:''}${resourcesManager.error?`<p class="inline-error" role="alert">${esc(resourcesManager.error)}</p>`:''}<div class="manager-toolbar">${button('manager-dialog-cancel',t('cancel'),null,'secondary')}${button('resources-confirm',t('managerConfirm'),'trash','danger')}</div></section>`;
}

function managerRecoveryMarkup(){return `<section class="manager-recovery" role="status"><h3>${icon('alert')}${esc(t('managerRecoveryTitle'))}</h3><p>${esc(t('managerRecoveryHelp'))}</p><pre class="notice-pre">${esc(manager.status?.error||t('managerRecoveryTitle'))}</pre><p class="fine">${esc(t('managerRecoveryRestoreHelp'))}</p><div class="manager-toolbar">${button('manager-refresh',t('retry'),'refresh','secondary')}${button('manager-restore',t('managerRestore'),'import','primary')}</div></section>`;}
function managerCollectionsMarkup(){const collections=(manager.status?.collections||[]).filter(c=>c.name.toLocaleLowerCase().includes(manager.collectionQuery.toLocaleLowerCase()));return `<div class="manager-toolbar">${button('manager-create',t('managerCreate'),'folder','secondary')}${button('manager-merge',t('managerMerge'),'transfer','secondary',manager.selectedCollections.size?'':'disabled')}</div><label class="sr-only" for="managerCollectionQuery">${esc(t('managerFilterCollections'))}</label><input id="managerCollectionQuery" type="search" value="${esc(manager.collectionQuery)}" placeholder="${esc(t('managerFilterCollections'))}"><div class="manager-selection"><span>${esc(t('selectedCollections',{count:manager.selectedCollections.size}))}</span>${button('manager-collections-all',t('selectAll'),'check')}${button('manager-collections-none',t('selectNone'),null)}</div><div class="manager-collections">${collections.length?collections.map(c=>`<div class="manager-collection"><label><input type="checkbox" data-manager-collection="${esc(c.id)}" ${manager.selectedCollections.has(String(c.id))?'checked':''}><span><strong>${esc(c.name)}</strong><small>${esc(t('managerConversationCount',{count:formatCount(c.count)}))}</small></span></label><div>${iconButton('manager-browse',t('managerBrowse'),'books',`data-id="${esc(c.id)}"`)}${iconButton('manager-rename',t('managerRename'),'text',`data-id="${esc(c.id)}"`)}${iconButton('manager-delete-collection',t('managerDeleteCollection'),'trash',`data-id="${esc(c.id)}"`)}</div></div>`).join(''):`<p class="manager-empty">${esc(t(collections.length||manager.collectionQuery?'noResults':'managerNoCollections'))}</p>`}</div>`;}
function managerFilesMarkup(){const collections=manager.status?.collections||[];return `<div class="manager-filters"><div class="field"><label for="managerCollection">${esc(t('collections'))}</label>${select('managerCollection',[['',t('allCollections')],...collections.map(c=>[c.id,c.name])],manager.collectionId)}</div><div class="field"><label for="managerProvider">${esc(t('provider'))}</label>${select('managerProvider',[['',t('allProviders')],...['openai','anthropic','grok','google-ai-studio','openrouter','lm-studio','venice','gemini','meta'].map(p=>[p,providerLabel(p)])],manager.provider)}</div></div><div class="manager-search"><label class="sr-only" for="managerQuery">${esc(t('search'))}</label><input id="managerQuery" type="search" value="${esc(manager.query)}" placeholder="${esc(t('managerSearchHint'))}">${button('manager-search',t('search'),'search','secondary')}</div><div class="manager-selection"><span id="managerSelectionCount">${esc(manager.allMatching?t('managerAllSelected',{count:formatCount(manager.total)}):t('managerSelected',{count:formatCount(manager.selected.size)}))}</span>${button('manager-select-page',t('managerSelectPage'),'check')}${button('manager-select-all',t('managerSelectAll'),null, '',manager.total?'':'disabled')}${button('manager-select-none',t('selectNone'),null)}</div><div class="manager-files" aria-busy="${manager.loading}">${manager.files.length?manager.files.map(file=>`<label class="manager-file"><input type="checkbox" data-manager-file="${esc(file.id)}" ${manager.allMatching||manager.selected.has(String(file.id))?'checked':''} ${manager.allMatching?'disabled':''}><span><strong>${esc(file.title||t('untitled'))}</strong><small>${esc(file.collection||'')} · ${esc(providerLabel(file.provider))}${file.turnCount!=null?' · '+esc(t('managerMessageCount',{count:formatCount(file.turnCount)})):''}</small></span></label>`).join(''):`<p class="manager-empty">${esc(t(manager.loading?'loading':'noResults'))}</p>`}</div><div class="manager-pagination"><span>${esc(t('managerResults',{count:formatCount(manager.total)}))} · ${esc(t('pageUnknown',{page:manager.page}))}</span><div>${iconButton('manager-prev',t('previous'),'left',manager.page<=1?'disabled':'')}${iconButton('manager-next',t('next'),'right',manager.page*manager.pageSize>=manager.total?'disabled':'')}</div></div><div class="manager-toolbar">${[['move','managerMove','transfer'],['copy','managerCopy','copy'],['deleteConversations','managerDeleteSelected','trash']].map(([operation,label,ico])=>button('manager-selected-action',t(label),ico,'secondary',`data-operation="${operation}" ${managerCount()?'':'disabled'}`)).join('')}</div><p class="fine">${esc(t('managerSelectionHelp'))}</p>`;}
function storageCompressionMarkup(){const storage=manager.status?.storage||{},active=storage.profile,choice=manager.compressionChoice||active,known=['7z','zip6'].includes(active),pending=Number(storage.pendingCleanupBytes||0);return `<section class="status-card storage-compression" aria-labelledby="storageCompressionTitle"><h3 id="storageCompressionTitle">${esc(t('storageCompression'))}</h3>${storage.preview?`<p class="info-box" id="storagePreviewNotice">${esc(t('storagePreview'))}</p>`:''}<p class="storage-active" id="storageActiveProfile" data-profile="${esc(active||'')}" role="status">${esc(t('storageActive'))}: <strong>${esc(compressionLabel(active))}</strong></p>${known?settingsField('storageProfile','storageCompression',select('storageProfile',[['7z',t('storageHigh')],['zip6',t('storageFaster')]],choice,'aria-describedby="storageCompressionHelp"')):''}<p id="storageCompressionHelp" class="fine">${esc(t('storageCompressionHelp'))}</p><p class="fine">${esc(storage.conversionRequiredBytes!=null?t('storageConversionSpace',{size:bytesLabel(storage.conversionRequiredBytes)}):t('storageConversionSpaceUnknown'))}</p><div class="button-row">${button('storage-convert',t('storageApply'),'archive','secondary',known&&choice!==active?'':'disabled')}${button('manager-maintenance',t('storageClearCache'),'refresh','secondary','data-operation="clearCache"')}</div>${pending?`<p class="info-box storage-cleanup" role="status">${esc(t('storageCleanupPending',{size:bytesLabel(pending)}))}</p>`:''}</section>`;}
function managerStorageMarkup(){const status=manager.status||{},search=status.searchStatus||{};return `<p class="fine">${esc(t('managerStorageHelp'))}</p>${storageCompressionMarkup()}<div class="status-card"><h3>${esc(t('managerHealth'))}</h3><p class="fine">${esc(t('storageCompressedIndex'))}: ${esc(bytesLabel(status.storage?.indexCompressedBytes??status.storage?.indexBytes))}${search.indexedPassages!=null||search.indexed!=null?' · '+esc(t('managerIndexed',{count:formatCount(search.indexedPassages??search.indexed)})):''}</p><div class="button-row">${button('manager-maintenance',t('managerVerify'),'shield','secondary','data-operation="verify"')}${button('manager-maintenance',t('managerCompact'),'archive','secondary','data-operation="compact"')}${button('manager-maintenance-confirm',t('managerCleanup'),'trash','secondary','data-operation="cleanup"')}</div></div><div class="status-card"><h3>${esc(t('managerIndexes'))}</h3><p class="fine">${esc(t('managerIndexHelp'))}</p><div class="button-row">${button('manager-rebuild',t('buildIndex'),'refresh','secondary')}${button('manager-maintenance-confirm',t('managerClearIndex'),'trash','secondary','data-operation="clearIndex"')}</div></div><div class="status-card"><h3>${esc(t('managerBackupTitle'))}</h3><p class="fine">${esc(t('managerBackupHelp'))}</p><div class="button-row">${button('manager-backup',t('managerBackup'),'export','secondary')}${button('manager-restore',t('managerRestore'),'import','secondary')}</div></div><div class="manager-danger"><h3>${esc(t('managerClear'))}</h3><p class="fine">${esc(t('managerClearHelp'))}</p>${button('manager-clear',t('managerClear'),'trash','danger')}</div>`;}
function managerDialogMarkup(){const d=manager.dialog,title=managerTitle(d.operation);if(d.stage==='resources-confirm')return resourceConfirmationMarkup(d);if(d.stage==='result')return `<div class="manager-dialog"><h3>${esc(d.title||t('done'))}</h3><pre class="notice-pre">${esc(d.message)}</pre>${button('manager-dialog-cancel',t('done'),'check','primary')}</div>`;
 if(d.stage==='confirm'){const p=d.preview||{},count=p.count??p.selected??0;return `<div class="manager-dialog"><h3>${esc(title)}</h3><p>${esc(t(d.operation==='restore'?'managerRestoreConfirm':d.operation==='clear'?'managerClearConfirm':d.operation==='cleanup'?'managerCleanupConfirm':d.operation==='clearIndex'?'managerClearIndexConfirm':'managerActionConfirm',{count:formatCount(count)}))}</p>${d.name?`<p class="manager-target-name">${esc(d.name)}</p>`:''}${!['restore','clearIndex','cleanup'].includes(d.operation)?`<div class="info-box">${esc(t('managerPreviewCounts',{count:formatCount(count),duplicates:formatCount(p.duplicates||0),conflicts:formatCount(p.conflicts||0)}))}${['move','merge','copy'].includes(d.operation)?'<br>'+esc(t('managerConflictHelp')):''}</div>`:''}${d.operation==='restore'?`<div class="info-box">${esc(t('managerRestoreCounts',{count:formatCount(p.conversations??p.count??0),collections:formatCount(Array.isArray(p.collections)?p.collections.length:p.collections??0)}))}</div>`:''}<div class="manager-toolbar">${button('manager-dialog-cancel',t('cancel'),null,'secondary')}${button('manager-confirm',t('managerConfirm'),'check', ['clear','deleteConversations','deleteCollection','restore'].includes(d.operation)?'danger':'primary')}</div></div>`;}
 const needsName=['create','rename'].includes(d.operation);const candidates=(manager.status?.collections||[]).filter(c=>d.operation!=='deleteCollection'||String(c.id)!==String(d.args.collectionId));return `<div class="manager-dialog"><h3>${esc(title)}</h3>${needsName?settingsField('managerName','collectionName',`<input id="managerName" value="${esc(d.name||'')}" maxlength="200" autocomplete="off">`):`<p class="fine">${esc(t('managerActionCount',{count:formatCount(d.count||0)}))}</p>${d.operation==='deleteCollection'?`<label class="check-field"><input type="checkbox" id="managerMoveFirst"><span>${esc(t('managerMoveBeforeDelete'))}</span></label>`:''}<div id="managerDestinationFields" ${d.operation==='deleteCollection'?'hidden':''}>${settingsField('managerDestination','managerDestination',select('managerDestination',[...candidates.map(c=>[c.id,c.name]),['__new__',t('managerNewDestination')]],candidates[0]?.id||'__new__'))}<div id="managerNewNameField" ${candidates.length?'hidden':''}>${settingsField('managerNewName','collectionName','<input id="managerNewName" maxlength="200" autocomplete="off">')}</div></div>${d.operation==='copy'?settingsCheck('managerCopyBookmarks','managerCopyBookmarks','managerCopyBookmarksHelp',false):''}${d.operation==='merge'?settingsCheck('managerRemoveEmpty','managerRemoveEmpty','',false):''}` }<div class="manager-toolbar">${button('manager-dialog-cancel',t('cancel'),null,'secondary')}${button('manager-dialog-next',t(needsName?'save':'managerPreview'),'right','primary')}</div></div>`;}
async function refreshManager(){if(!$('#managerRoot'))return;if(manager.view==='resources')return refreshResources();const request=++manager.request;manager.loading=true;manager.error='';renderManager();try{const status=await invoke('manager.status');if(request!==manager.request||!$('#managerRoot'))return;manager.status=status;reconcileDedupReviewRevision(status.revision);manager.compressionChoice=status.storage?.profile||null;const valid=new Set((status.collections||[]).map(c=>String(c.id)));manager.selectedCollections=new Set([...manager.selectedCollections].filter(id=>valid.has(id)));if(manager.collectionId&&!valid.has(manager.collectionId))manager.collectionId='';if(manager.view==='conversations'&&!status.recoveryMode)await loadManagerFiles(false,request);}catch(error){manager.error=error.message||String(error);}finally{if(request===manager.request){manager.loading=false;renderManager();}}}
async function loadManagerFiles(reset=true,ownedRequest){if(reset){manager.page=1;manager.selected.clear();manager.allMatching=false;}const request=ownedRequest??++manager.request;manager.loading=true;manager.error='';renderManager();try{const result=await invoke('manager.files',{collectionId:manager.collectionId,query:manager.query,provider:manager.provider,page:manager.page,pageSize:manager.pageSize,sort:'title'});if(request!==manager.request)return;manager.files=result.files||[];manager.total=Number(result.total??manager.files.length);if(manager.page>1&&!manager.files.length){manager.page=1;return loadManagerFiles(false);}if(result.revision!=null&&manager.status)manager.status.revision=result.revision;}catch(error){manager.error=error.message||String(error);}finally{if(request===manager.request){manager.loading=false;renderManager();}}}
function showManagerDialog(operation,args={},name=''){if(state.operation)return toast(t('operationRunning'),true);manager.error='';manager.dialog={operation,args,stage:'edit',name,count:operation==='merge'?(args.collectionIds||[]).reduce((n,id)=>n+Number(managerCollection(id)?.count||0),0):operation==='deleteCollection'?Number(managerCollection(args.collectionId)?.count||0):managerCount()};renderManager();queueMicrotask(()=>$('#managerName, #managerDestination')?.focus());}
async function previewManager(args,name=''){manager.loading=true;manager.error='';renderManager();try{const preview=await invoke('manager.preview',args);manager.dialog={stage:'confirm',operation:args.operation,args:{...args,expectedRevision:preview.revision??manager.status?.revision},preview,name};}catch(error){manager.error=error.message||String(error);}finally{manager.loading=false;renderManager();}}
async function nextManagerDialog(){const d=manager.dialog;if(!d)return;const args={...d.args,operation:d.operation};if(['create','rename'].includes(d.operation)){args.name=$('#managerName').value.trim();if(!args.name)throw new Error(t('managerNameRequired'));return executeManager('manager.mutate',{...args,expectedRevision:manager.status?.revision});}if(d.operation!=='deleteCollection'||$('#managerMoveFirst')?.checked){const target=$('#managerDestination').value;if(target==='__new__'){args.targetName=$('#managerNewName').value.trim();if(!args.targetName)throw new Error(t('managerNameRequired'));}else args.targetId=target;}if(d.operation==='copy')args.copyBookmarks=$('#managerCopyBookmarks').checked;if(d.operation==='merge')args.removeEmpty=$('#managerRemoveEmpty').checked;await previewManager(args,args.targetName||managerCollection(args.targetId)?.name||d.name);}
async function reconcileManagerReader(result){analytics?.invalidate();if(typeof result?.localCollection==='string')state.settings.localCollection=result.localCollection;if(result?.reading)state.reading=normalizeReading(result.reading);if(mode()!=='local')return;const oldRef=result?.clearAll||result?.operation==='clear'?null:state.threadRef?{...state.threadRef}:null;clearTimeout(positionTimer);pendingPosition=null;for(const [key] of failedPositionWrites){try{if(JSON.parse(key).mode==='local')failedPositionWrites.delete(key);}catch{}}reader?.destroy();reader=null;state.thread=null;state.threadKey='';state.threadRef=null;state.resourceImageContext=null;renderShell();state.page=1;await loadCollections();if(oldRef?.id){const remap=result?.remap||result?.remappedIds||{},id=remap[oldRef.id]||oldRef.id;if((result?.removedIds||[]).includes(id))return;try{const thread=await invoke('thread',{mode:'local',id});if(thread?.id)await openThread({...thread,mode:'local',serverUrl:''});}catch{/* A deleted conversation leaves the established empty reader state. */}}}
async function executeManager(action,args={},title){if(state.operation)return toast(t('operationRunning'),true);manager.error='';state.operation={operation:action,title:title||managerTitle(args.operation),phase:'starting'};renderManager();renderOperation();try{flushPosition();const result=await invoke(action,args);if(result?.cancelled){toast(t('managerCancelled'));return result;}manager.dialog=null;manager.selected.clear();manager.allMatching=false;manager.selectedCollections.clear();if(['manager.mutate','manager.restore'].includes(action))await reconcileManagerReader(result);await refreshManager();const cleanupWarning=cleanupReclaimWarning(result);if(cleanupWarning)manager.error=cleanupWarning;else if(result?.deduplicationError)manager.error=dt('cleanupFailed')+' '+result.deduplicationError;if(['manager.maintenance','manager.backup'].includes(action)){manager.dialog={stage:'result',title:title||t('done'),message:typeof result?.info==='string'?result.info:result?.path?`${t('managerBackupSaved')}\n${result.path}`:JSON.stringify(result?.info||result,null,2)};}toast(cleanupWarning||(result?.deduplication?.removed?dt('summary',{count:formatCount(result.deduplication.removed)}):t('managerSaved')),!!cleanupWarning);return result;}catch(error){manager.error=error.message||String(error);throw error;}finally{state.operation=null;renderOperation();renderManager();}}
async function convertStorage(){
 if(state.operation)return toast(t('operationRunning'),true);
 const profile=$('#storageProfile')?.value;if(!['7z','zip6'].includes(profile)||profile===manager.status?.storage?.profile)return;
 manager.error='';state.operation={operation:'storage.convert',title:t('storageConverting'),phase:'starting'};renderManager();renderOperation();
 let result,failure;
 try{flushPosition();result=await invoke('storage.convert',{profile});}catch(error){failure=error;}
 finally{state.operation=null;renderOperation();await refreshManager();if(failure){manager.error=failure.message||String(failure);renderManager();}}
 if(failure)throw failure;
 toast(t(result?.cancelled?'storageCancelled':Number(manager.status?.storage?.pendingCleanupBytes||0)?'storageConvertedPending':'storageConverted'));
 return result;
}
async function managerRestore(){if(state.operation)return toast(t('operationRunning'),true);manager.loading=true;manager.error='';state.operation={operation:'manager.restore.preview',title:t('managerRestore'),phase:'starting'};renderManager();renderOperation();try{const picked=await invoke('manager.restore.pick');if(!picked?.path)return;manager.dialog={stage:'confirm',operation:'restore',args:{path:picked.path},name:picked.name||picked.path,preview:picked.info||{}};}catch(error){manager.error=error.message||String(error);}finally{manager.loading=false;state.operation=null;renderOperation();renderManager();}}
const managerActions={...dedupActions,
 'storage-convert':convertStorage,
 'manager-refresh':refreshManager,'manager-view':el=>{manager.view=el.dataset.view;manager.dialog=null;return manager.view==='resources'?refreshResources():manager.view==='conversations'?loadManagerFiles(false):renderManager();},
 'resources-refresh':refreshResources,'resources-delete':el=>confirmResourceClear(el.dataset.cacheKey),'resources-clear-all':()=>confirmResourceClear(),'resources-confirm':()=>manager.dialog?.stage==='resources-confirm'?updateResources('resources.clear',manager.dialog.args):undefined,
 'manager-create':()=>showManagerDialog('create'),'manager-rename':el=>showManagerDialog('rename',{collectionId:el.dataset.id},managerCollection(el.dataset.id)?.name),'manager-browse':el=>{manager.collectionId=el.dataset.id;manager.view='conversations';return loadManagerFiles();},
 'manager-collections-all':()=>{for(const c of manager.status?.collections||[])if(c.name.toLocaleLowerCase().includes(manager.collectionQuery.toLocaleLowerCase()))manager.selectedCollections.add(String(c.id));renderManager();},'manager-collections-none':()=>{manager.selectedCollections.clear();renderManager();},
 'manager-merge':()=>showManagerDialog('merge',{collectionIds:[...manager.selectedCollections]}),'manager-delete-collection':el=>showManagerDialog('deleteCollection',{collectionId:el.dataset.id},managerCollection(el.dataset.id)?.name),
 'manager-search':()=>{manager.query=$('#managerQuery').value.trim();return loadManagerFiles();},'manager-prev':()=>{manager.page--;return loadManagerFiles(false);},'manager-next':()=>{manager.page++;return loadManagerFiles(false);},
 'manager-select-page':()=>{manager.allMatching=false;manager.files.forEach(f=>manager.selected.add(String(f.id)));renderManager();},'manager-select-all':()=>{manager.allMatching=true;manager.selected.clear();renderManager();},'manager-select-none':()=>{manager.allMatching=false;manager.selected.clear();renderManager();},
 'manager-selected-action':el=>el.dataset.operation==='deleteConversations'?previewManager({operation:'deleteConversations',...managerSelection()}):showManagerDialog(el.dataset.operation,managerSelection()),
 'manager-dialog-cancel':()=>{const resourceDialog=manager.dialog?.stage==='resources-confirm'?manager.dialog:null;manager.dialog=null;manager.error='';renderManager();if(resourceDialog)queueMicrotask(()=>{const node=resourceDialog.args.conversationKey?$$('[data-action="resources-delete"]').find(el=>el.dataset.cacheKey===resourceDialog.args.conversationKey):$('[data-action="resources-clear-all"]');node?.focus({preventScroll:true});});},'manager-dialog-next':nextManagerDialog,
 'manager-clear':()=>previewManager({operation:'clear'}),'manager-confirm':()=>{const d=manager.dialog;return executeManager(d.operation==='restore'?'manager.restore':['clearIndex','cleanup'].includes(d.operation)?'manager.maintenance':'manager.mutate',d.args);},
 'manager-maintenance':el=>executeManager('manager.maintenance',{operation:el.dataset.operation},t(el.dataset.operation==='verify'?'managerVerify':'managerCompact')),
 'manager-maintenance-confirm':el=>{manager.dialog={stage:'confirm',operation:el.dataset.operation,args:{operation:el.dataset.operation},preview:{}};renderManager();},
 'manager-backup':()=>executeManager('manager.backup',{},t('managerBackup')),'manager-restore':managerRestore,'manager-rebuild':()=>executeManager('semantic.index',{},t('buildIndex'))
};

// A speech-only Save must not rebuild the reader and dispose its active audio.
function readerSettingsFingerprint(){return JSON.stringify($$('#settingsForm input[id^="pref"], #settingsForm select[id^="pref"]').filter(node=>node.id!=='prefHideIntermediateJson').map(node=>[node.id,node.type==='checkbox'?node.checked:node.value]));}
function showSettings(tab='appearance'){
 if(modalKind==='settings'){selectSettingsTab(tab);return;}if(modalParents.at(-1)?.kind==='settings'){closeModal();selectSettingsTab(tab);return;}
 restoreAppearancePreview();const origin=document.activeElement;suspendModal();++ollamaSession;settingsTab=tab;modalLastFocus=origin;modalKind='settings';const s=state.settings;
 const tabs=[['appearance','sun'],['reading','books'],['textToSpeech','resume'],['sources','server'],['searchSettings','search'],['databaseManager','archive'],['data','folder']];
 const iconImport=bridge?.capabilities?.localIconCatalogue?`<div class="field"><p class="fine">${esc(t('viewerIconsHelp'))}</p>${button('import-viewer-icons',t('viewerIconsImport'),'folder','secondary')}<output id="viewerIconsStatus" role="status"></output></div>`:'';
 const appearance=`<h3>${esc(t('appearance'))}</h3><p class="fine">${esc(t('appearanceHelp'))}</p><div class="field-row">${settingsField('prefLanguage','language',select('prefLanguage',[['en','English'],['hu','Magyar'],['de','Deutsch'],['fr','Français'],['ja','日本語']],s.language))}${settingsField('prefTheme','colorMode',select('prefTheme',['system','light','dark'].map(v=>[v,t(v)]),s.theme))}</div><div class="field-row appearance-palettes">${appearanceChoice('prefUiPalette','uiPalette','palette',UI_PALETTES,s.uiPalette)}${appearanceChoice('prefCodeTheme','codeTheme','code',CODE_THEMES,s.codeTheme)}</div><p class="fine appearance-independence">${esc(t('appearanceIndependence'))}</p>${settingsField('prefFont','fontSize',select('prefFont',['small','normal','large','xl'].map(v=>[v,t(v)]),s.fontSize))}${settingsField('prefSourceSwitchWidth','sourceSwitchWidth',select('prefSourceSwitchWidth',SOURCE_SWITCH_WIDTHS.map(v=>[v,t({'server-wider':'sourceSwitchWidthServer',equal:'sourceSwitchWidthEqual','local-wider':'sourceSwitchWidthLocal'}[v])]),s.sourceSwitchWidth||'equal','aria-describedby="sourceSwitchWidthDescription"'))}<p id="sourceSwitchWidthDescription" class="fine">${esc(t('sourceSwitchWidthHelp'))}</p>${waveBackgroundSetting(s.waveVideoBackground)}${welcomeVideoSettings(s)}${settingsField('prefRemoteImages','onlineImages',select('prefRemoteImages',REMOTE_IMAGE_MODES.map(value=>[value,t(value==='click'?'onlineImagesClick':'onlineImagesAuto')]),s.remoteImages||'auto'),'onlineImagesHelp')}${settingsCheck('prefAnalyticsStyledBars','analyticsStyledBars','analyticsStyledBarsHelp',s.analyticsStyledBars)}${settingsField('prefPromptExpandStyle','promptExpandStyle',select('prefPromptExpandStyle',PROMPT_EXPAND_STYLES.map((value,index)=>[value,`${index+1} · ${t('promptStyle_'+value)}`]),s.promptExpandStyle||'outlined-right'))}${settingsCheck('prefContrast','highContrast','highContrastHelp',s.highContrast)}${settingsCheck('prefAnimations','animations','animationsHelp',s.animations)}${iconImport}`;
 const reading=`<h3>${esc(t('reading'))}</h3><p class="fine">${esc(t('readingHelp'))}</p><div class="field-row">${settingsField('prefList','listMode',select('prefList',[['pages',t('pages')],['scroll',t('scroll')]],s.listMode))}${settingsField('prefPageSize','pageSize',select('prefPageSize',[20,25,50,100,200].map(v=>[v,String(v)]),s.pageSize))}</div>${settingsField('prefSort','sort',select('prefSort',['updated','title','length'].map(v=>[v,t(v)]),s.sort))}${settingsCheck('prefCompact','compact','compactHelp',s.compact)}${settingsCheck('prefHideIntermediateJson','hideIntermediateJson','hideIntermediateJsonHelp',s.hideIntermediateJson===true)}${settingsCheck('prefCodeWrap','codeWrap','codeWrapHelp',s.codeWrap===true)}${settingsCheck('prefCodeLineNumbers','codeLineNumbers','codeLineNumbersHelp',s.codeLineNumbers===true)}${settingsCheck('prefHtmlPreviewExternalResources','htmlPreviewExternalResources','htmlPreviewExternalResourcesHelp',s.htmlPreviewExternalResources!==false)}<div class="info-box">${esc(t('readingSavedHelp'))}</div>${button('reading-dialog',t('savedReading'),'bookmark','secondary')}`;
 const sources=`<h3>${esc(t('sources'))}</h3><p class="fine">${esc(t('sourcesHelp'))}</p>${settingsField('prefServer','serverAddress',`<input id="prefServer" type="url" value="${esc(s.serverUrl)}" spellcheck="false" list="prefServers"><datalist id="prefServers">${(s.serverAddresses||[]).map(url=>option(url,url)).join('')}</datalist>`)}<div class="server-support-settings">${button('server-search-setup',t('serverSearchSetup'),'info','secondary')}</div><div class="settings-section">${settingsField('prefDirectoryMode','startingDirectory',select('prefDirectoryMode',[['last',t('lastUsed')],['custom',t('custom')]],s.directoryMode))}${settingsField('prefDirectory','customDirectory',`<div class="input-actions"><input id="prefDirectory" value="${esc(s.customDirectory)}" spellcheck="false">${button('browse-directory',t('browse'),'folder','secondary')}</div>`)}<div class="fine">${esc(t('directoryFallback'))}</div></div>`;
 const search=`<h3>${esc(t('searchSettings'))}</h3><p class="fine">${esc(t('searchSettingsHelp'))}</p><div class="status-card"><h3>${esc(t('semanticModel'))}</h3><p class="fine">${esc(t('semanticHelp'))} ${esc(t('localMeaningHelp'))}</p><p class="model-name">Xenova/paraphrase-multilingual-MiniLM-L12-v2 <span class="model-badge">${esc(t('modelBuiltIn'))}</span></p><div id="semanticStatus" class="fine"></div><div class="button-row">${button('semantic-setup',t('setupModel'),'import','secondary')}${button('semantic-index',t('buildIndex'),'refresh','secondary')}${button('semantic-status',t('checkStatus'),'info')}</div><div class="text-index-status"><div id="textIndexStatus" class="fine"></div>${button('search-prepare',t('searchPrepare'),'archive','secondary')}</div></div><div class="settings-section"><h3>${esc(t('ollama'))}</h3><p class="fine">${esc(t('ollamaHelp'))} ${esc(t('modelSeparateHelp'))}</p>${settingsField('prefOllamaUrl','ollamaAddress',`<div class="input-actions"><input id="prefOllamaUrl" type="url" value="${esc(s.ollamaUrl||'http://127.0.0.1:11434')}" spellcheck="false">${button('ollama-load',t('loadModels'),'refresh','secondary')}</div>`)}<div id="ollamaStatus" class="ollama-status" role="status"></div><div class="button-row">${button('ollama-start',t('startOllama'),'resume','secondary','id="ollamaStart" disabled')}</div>${settingsField('prefOllamaModel','embeddingModel',`<div class="ollama-model-row">${select('prefOllamaModel',[[s.ollamaModel||'',s.ollamaModel||t('selectModel')]],s.ollamaModel)}${button('ollama-test',t('testOllama'),'check','secondary','id="ollamaTest"')}</div>`)}<div id="ollamaTestStatus" class="ollama-model-help" role="status"></div><details class="ollama-installed"><summary>${esc(t('modelManage'))}</summary><div id="ollamaInstalled"></div></details><div class="ollama-download">${settingsField('ollamaDownloadModel','downloadEmbedding',`<input id="ollamaDownloadModel" value="embeddinggemma" spellcheck="false">`)}<p class="fine">${esc(t('ollamaDownloadHelp'))}</p><div class="button-row">${button('ollama-pull',t('downloadEmbedding'),'import','secondary')}${button('ollama-catalog',t('embeddingCatalog'),'link')}</div></div></div>`;
 const data=`<h3>${esc(t('data'))}</h3><p class="fine">${esc(t('dataHelp'))}</p><div class="field"><label>${esc(t('dataDirectory'))}</label><div class="info-box" style="margin:0">${esc(state.dataDir)}</div></div>${button('open-data',t('openData'),'folder','secondary')}<div class="info-box">${esc(t('dataContents'))}</div><p class="fine">${esc(t('windowSaved'))}</p><div class="settings-section"><h3>${esc(t('clearReading'))}</h3><p class="fine">${esc(t('clearReadingHelp'))}</p>${readingSourceContext(activeReadingSource(),'clearReadingSource')}<div class="button-row">${button('clear-positions',t('clearPositions'),'history','secondary')}${button('clear-bookmarks',t('clearBookmarks'),'bookmark','secondary')}${button('clear-reading-all',t('clearAllReading'),'trash','secondary')}</div></div>`;
 $('#modalRoot').innerHTML=`<div class="modal-overlay"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><header class="modal-header"><h2 id="modalTitle">${esc(t('settings'))}</h2>${iconButton('modal-close',t('close'),'close')}</header><div id="modalOperation" hidden></div><form id="settingsForm" class="settings-form"><div class="settings-layout"><nav class="settings-nav" aria-label="${esc(t('settings'))}">${tabs.map(([key,name])=>`<button type="button" data-action="settings-tab" data-tab="${key}" aria-pressed="${key===tab}">${icon(name)}${esc(t(key))}</button>`).join('')}</nav><div class="settings-panel">${[['appearance',appearance],['reading',reading],['textToSpeech',tts.settingsHTML()],['sources',sources],['searchSettings',search],['databaseManager','<div id="managerRoot"></div>'],['data',data]].map(([key,content])=>`<section data-settings-panel="${key}" ${key===tab?'':'hidden'}>${content}</section>`).join('')}</div></div><footer class="modal-footer">${button('modal-close',t('cancel'),'','secondary')}<button type="submit" class="primary">${icon('check')}${esc(t('save'))}</button></footer></form></section></div>`;
 $('#settingsForm').initialReaderSettings=readerSettingsFingerprint();
 tts.bindSettings($('[data-settings-panel="textToSpeech"]'));
 renderSemanticStatus();renderOperation();if(tab==='databaseManager')safe(refreshManager);if(tab==='searchSettings')safe(loadOllamaModels);queueMicrotask(()=>$('.settings-nav [aria-pressed="true"]')?.focus());
}
function selectSettingsTab(tab){if(tab!=='textToSpeech')tts.disposeTest();settingsTab=tab;$$('[data-settings-panel]').forEach(el=>el.hidden=el.dataset.settingsPanel!==tab);$$('[data-action="settings-tab"]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tab===tab)));$('.settings-panel').scrollTop=0;if(tab==='databaseManager')safe(refreshManager);if(tab==='searchSettings')safe(loadOllamaModels);}
async function applySettings(){const returnToSearch=modalParents.at(-1)?.kind==='search-options',visibilityChanged=state.settings.hideIntermediateJson!==$('#prefHideIntermediateJson').checked,readerSettingsChanged=$('#settingsForm').initialReaderSettings!==readerSettingsFingerprint();const values={language:$('#prefLanguage').value,theme:$('#prefTheme').value,uiPalette:$('#prefUiPalette').value,codeTheme:$('#prefCodeTheme').value,sourceSwitchWidth:$('#prefSourceSwitchWidth').value,fontSize:$('#prefFont').value,highContrast:$('#prefContrast').checked,animations:$('#prefAnimations').checked,analyticsStyledBars:$('#prefAnalyticsStyledBars').checked,waveVideoBackground:$('#prefWaveVideoBackground').checked,waveVideoWelcome:$('#prefWaveVideoWelcome').checked,holidayVideoWelcome:$('#prefHolidayVideoWelcome').checked,promptExpandStyle:$('#prefPromptExpandStyle').value,remoteImages:$('#prefRemoteImages').value,listMode:$('#prefList').value,pageSize:Number($('#prefPageSize').value),sort:$('#prefSort').value,compact:$('#prefCompact').checked,hideIntermediateJson:$('#prefHideIntermediateJson').checked,codeWrap:$('#prefCodeWrap').checked,codeLineNumbers:$('#prefCodeLineNumbers').checked,htmlPreviewExternalResources:$('#prefHtmlPreviewExternalResources').checked,serverUrl:$('#prefServer').value.trim(),directoryMode:$('#prefDirectoryMode').value,customDirectory:$('#prefDirectory').value.trim(),ollamaUrl:$('#prefOllamaUrl').value.trim(),ollamaModel:$('#prefOllamaModel').value};values.serverAddresses=[...new Set([values.serverUrl,...(state.settings.serverAddresses||[])].filter(Boolean))];const serverChanged=values.serverUrl!==state.settings.serverUrl;if(serverChanged&&mode()==='server'){++threadRequest;threadLoading=false;++listRequest;}flushPosition();const previousTts=JSON.parse(JSON.stringify(tts.config));let ttsSaved=false;try{await tts.saveSettings();ttsSaved=true;await saveSettings(values);}catch(error){if(ttsSaved){try{await tts.restoreSettings(previousTts);}catch(rollback){error=new Error(error.message+' The previous speech preferences could not be restored: '+rollback.message);}}restoreAppearancePreview();throw error;}closeModal();if(!readerSettingsChanged){if(visibilityChanged)renderList();toast(t('saved'));return;}if(returnToSearch){renderShell();toast(t('saved'));return;}state.page=1;if(serverChanged&&mode()==='server'){state.thread=null;state.threadKey='';state.resourceImageContext=null;}renderShell();await loadCollections();toast(t('saved'));}
function renderSemanticStatus(){const node=$('#semanticStatus');if(!node)return;const s=state.searchStatus||{};const ready=s.modelReady||s.model?.ready||s.semantic?.modelReady||s.ready||false;const count=s.indexedPassages??s.indexedCount??s.passages??s.semantic?.indexedPassages??s.index?.count??0;node.textContent=`${t(ready?'modelReady':'modelNotReady')} · ${t('indexedPassages',{count:formatCount(typeof count==='number'?count:0)})}${s.needsIndexing?' · '+t('indexNeedsUpdate'):''}${s.modelBytes!=null?' · '+t('modelSize',{size:bytesLabel(s.modelBytes)}):''}${s.indexBytes!=null?' · '+t('modelIndexSize',{size:bytesLabel(s.indexBytes)}):''}`;const text=$('#textIndexStatus'),index=s.textIndex;if(text)text.textContent=index?.preview?t('searchPreviewIndex'):t('searchTextIndex')+' · '+t(index?.ready&&!index?.needsIndexing?'searchIndexReady':'indexNeedsUpdate')+(index?.bytes!=null?' · '+bytesLabel(index.bytes):'');}
function renderInstalledModels(result){const node=$('#ollamaInstalled');if(!node)return;const models=result.details||[];node.innerHTML=models.length?models.map(model=>{const index=model.index||{};return `<div class="installed-model"><div><strong>${esc(model.name||model.model)}</strong><small>${esc(bytesLabel(model.sizeBytes??model.bytes))} · ${esc(t(model.embedding===false?'modelChat':model.embedding==='unknown'?'testRequired':'embeddingModel'))}</small>${index.known?`<small>${esc(t(index.ready&&!index.stale?'modelIndexReady':'indexNeedsUpdate'))} · ${esc(t('indexedPassages',{count:formatCount(index.indexedPassages)}))} · ${esc(bytesLabel(index.bytes))}</small>`:''}</div>${iconButton('ollama-delete',t('remove'),'trash',`data-model="${esc(model.name||model.model)}" ${result.available===false?'disabled':''}`)}</div>`;}).join(''):`<p class="fine">${esc(t('noModels'))}</p>`;}
let ollamaDeleteDraft=null;
function confirmDeleteOllama(model){if(!model||state.operation)return;ollamaDeleteDraft={model,url:$('#prefOllamaUrl').value.trim()};modal(t('modelDeleteTitle'),`<p class="model-delete-name"><strong>${esc(model)}</strong></p><p class="model-delete-address">${esc(ollamaDeleteDraft.url)}</p><p>${esc(t('modelDeleteHelp'))}</p>`,`${button('modal-close',t('cancel'),'','secondary')}${button('ollama-delete-confirm',t('remove'),'trash','danger')}`,'ollama-delete',true);}
async function deleteOllamaModel(){const draft=ollamaDeleteDraft;if(!draft)return;const control=$('[data-action="ollama-delete-confirm"]');if(control)control.disabled=true;try{const result=await runOperation('ollama.delete',t('remove'),()=>invoke('ollama.delete',draft));if(!result)return;if(modalKind==='ollama-delete')closeModal();if(modalKind==='settings'&&$('#prefOllamaUrl')?.value.trim()===draft.url)renderOllamaDiscovery(result);ollamaDeleteDraft=null;}finally{if(control?.isConnected)control.disabled=false;}}

let ollamaDiscovery=null,ollamaRequest=0,ollamaTestRequest=0,ollamaSession=0;
function renderOllamaDiscovery(result,preferredModel){
 if(modalKind!=='settings'||!$('#prefOllamaModel'))return;
 ollamaDiscovery=result;
 const known=(result.models||[]).map(m=>typeof m==='string'?m:m.name||m.model).filter(Boolean);
 const unknown=(result.details||[]).filter(m=>m.embedding==='unknown').map(m=>m.name).filter(Boolean);
 const names=[...new Set([...known,...unknown])];
 const selectNode=$('#prefOllamaModel');const selected=preferredModel||selectNode.value||state.settings.ollamaModel;
 const missing=selected&&!names.includes(selected);if(missing)names.unshift(selected);
 selectNode.innerHTML=option('',t('selectModel'))+names.map(name=>option(name,missing&&name===selected?`${name} (${t('modelMissing')})`:unknown.includes(name)?`${name} (${t('testRequired')})`:name,selected)).join('');
 const available=result.available!==false;
 $('#ollamaStatus').className=`ollama-status ${available&&known.length?'success':''}`;
 $('#ollamaStatus').textContent=available?(known.length?t('ollamaConnected',{count:known.length}):t('noModels')):t(result.installed&&result.isLocal?'ollamaStopped':'ollamaUnavailable');
 $('#ollamaStart').disabled=!!result.available||!result.installed||!result.isLocal;
 $('#ollamaTest').disabled=!available||!selectNode.value||!!missing;
 renderInstalledModels(result);
 if(result.suggestedModel&&!$('#ollamaDownloadModel').value)$('#ollamaDownloadModel').value=result.suggestedModel;
}
async function loadOllamaModels(){
 const node=$('#prefOllamaUrl');if(!node)return;const url=node.value.trim()||state.settings.ollamaUrl,request=++ollamaRequest;$('#ollamaStatus').textContent=t('loading');$('#ollamaStart').disabled=true;
 const result=await invoke('ollama.models',{url});if(request!==ollamaRequest||modalKind!=='settings'||$('#prefOllamaUrl').value.trim()!==url)return;renderOllamaDiscovery(result);
}
async function startOllama(){const url=$('#prefOllamaUrl').value.trim(),session=ollamaSession;$('#ollamaStart').disabled=true;$('#ollamaStatus').textContent=t('loading');const result=await runOperation('ollama.start',t('startOllama'),()=>invoke('ollama.start',{url}));if(result&&modalKind==='settings'&&session===ollamaSession&&$('#prefOllamaUrl').value.trim()===url)renderOllamaDiscovery(result);}
async function testOllama(){
 const url=$('#prefOllamaUrl').value.trim(),model=$('#prefOllamaModel').value,request=++ollamaTestRequest,session=ollamaSession;if(!model)throw new Error(t('modelRequired'));
 const current=()=>modalKind==='settings'&&session===ollamaSession&&request===ollamaTestRequest&&$('#prefOllamaUrl')?.value.trim()===url&&$('#prefOllamaModel')?.value===model;
 $('#ollamaTest').disabled=true;$('#ollamaTestStatus').textContent=t('loading');try{const result=await runOperation('ollama.test',t('testOllama'),()=>invoke('ollama.test',{url,model}));if(!result||!current())return;$('#ollamaTestStatus').textContent=t(result.compatible?'ollamaTestPassed':'ollamaTestFailed',{dimensions:result.dimensions||0});}finally{if(current())$('#ollamaTest').disabled=!$('#prefOllamaModel').value;}
}
async function pullOllamaModel(){const url=$('#prefOllamaUrl').value.trim(),model=$('#ollamaDownloadModel').value.trim(),session=ollamaSession;if(!model)throw new Error(t('modelRequired'));const result=await runOperation('ollama.pull',t('downloadEmbedding'),()=>invoke('ollama.pull',{url,model}));if(result&&modalKind==='settings'&&session===ollamaSession&&$('#prefOllamaUrl').value.trim()===url){renderOllamaDiscovery(result,result.pulledModel||model);$('#ollamaTestStatus').textContent='';}}
async function browseDirectory(){const picked=await invoke('import.pick',{kind:'folder'});if(picked.paths?.[0]&&$('#prefDirectory')){$('#prefDirectory').value=picked.paths[0];$('#prefDirectoryMode').value='custom';}}
function showReading(tab=readingTab){readingTab=tab;readingDialogScope=activeReadingSource();flushPosition();modal(t('savedReading'),`${readingSourceContext(readingDialogScope,'readingScope')}<div class="reading-tabs"><button type="button" data-action="reading-tab" data-tab="recent" aria-pressed="${tab==='recent'}">${icon('history')}${esc(t('recent'))}</button><button type="button" data-action="reading-tab" data-tab="bookmarks" aria-pressed="${tab==='bookmarks'}">${icon('bookmark')}${esc(t('bookmarks'))}</button></div><div id="readingEntries"></div>`,button('modal-close',t('close'),'','secondary'),'reading');renderReadingEntries();}
let readingEntries=[],readingDialogScope=null;
async function renderReadingEntries(){
 const request=++readingRenderRequest,tab=readingTab,scope=readingDialogScope||activeReadingSource();
 const recent=Array.isArray(state.reading.recent)?state.reading.recent:Object.entries(state.reading.recent||{}).map(([key,v])=>({key,...v}));
 let entries=(tab==='bookmarks'?state.reading.bookmarks:[...recent].map(e=>typeof e==='string'?{key:e,...state.reading.positions[e]}:e)).filter(entry=>matchesReadingSource(entry,scope));
 if(!entries.length&&tab==='recent')entries=Object.entries(state.reading.positions).map(([key,value])=>({key,...value})).filter(entry=>matchesReadingSource(entry,scope)).reverse();
 const host=$('#readingEntries');if(!host)return;
 if(tab==='bookmarks')entries=entries.filter(entry=>{const ref=refFromEntry(entry),summary=ref&&thoughtsView.get(keyFor(ref));return !summary||!isHiddenViewEntry(entry,summary);});
 if(request!==readingRenderRequest||!$('#readingEntries'))return;readingEntries=entries;
 $('#readingEntries').innerHTML=readingEntries.length?readingEntries.map((entry,index)=>{const ref=refFromEntry(entry)||{},position=entry.position||state.reading.positions[entry.key]||entry,displayNumber=entry.turnIndex+1;return `<div class="reading-item">${icon(tab==='bookmarks'?'bookmark':'history')}<button type="button" class="reading-main" data-action="reading-open" data-index="${index}"><strong>${esc(entry.title||position.title||ref.conversationKey||t('untitled'))}</strong><span class="fine">${esc(t('readingSource',{mode:t(ref.mode==='server'?'serverOnly':'localOnly'),collection:ref.collection||''}))}${entry.turnIndex!=null&&displayNumber!=null?` · ${esc(t('messageNumber',{number:displayNumber}))}`:''}</span></button>${tab==='bookmarks'?iconButton('reading-remove',t('remove'),'trash',`data-index="${index}"`):''}</div>`;}).join(''):`<p class="fine">${esc(t(tab==='bookmarks'?'noBookmarks':'noRecent'))}</p>`;
}
async function openReading(index){const entry=readingEntries[index],ref=refFromEntry(entry);if(!ref)return;closeModal();const changeMode=ref.mode!==mode();if(ref.mode==='server'&&canonicalUrl(ref.serverUrl)!==canonicalUrl(state.settings.serverUrl)){++threadRequest;threadLoading=false;++listRequest;flushPosition();await rememberServer(ref.serverUrl);if(!changeMode){renderCaption();await loadCollections();}}if(changeMode)await switchMode(ref.mode||'local');await openThread(ref,readingTab==='bookmarks'?{turnIndex:entry.turnIndex,role:entry.role}:undefined);}
async function removeReading(index){const entry=readingEntries[index];state.reading=normalizeReading(await invoke('reading.save',{key:entry.key,sourceScope:readingDialogScope||activeReadingSource(),removeBookmark:{turnIndex:entry.turnIndex,role:entry.role}}));reader?.setBookmarks(state.reading.bookmarks.filter(b=>b.key===state.threadKey));renderReadingEntries();}
function showExport(){if(!state.thread)return;modal(t('exportTitle'),`<p>${esc(t('exportHelp'))}</p><div class="button-row">${button('export-md',t('exportMarkdown'),'file','primary')}${button('export-json',t('exportJson'),'file','secondary')}</div>`,button('modal-close',t('close'),'','secondary'),'export',true);}
async function doExport(format){const result=await invoke('export.conversation',{thread:state.thread,format});if(result?.cancelled)return;closeModal();toast(t('saved'));}
async function showAbout(){const info=await invoke('app.about');modal(t('about'),`<div class="about-brand"><span class="brand-mark">${icon('books')}</span><div><h3>ThreadShelf Local Reader</h3><div class="fine">${esc(info.version||state.version)}${Number(info.revision||state.revision)>0?' · '+esc(t('releaseRevision',{revision:Number(info.revision||state.revision)})):''}</div></div></div><p>${esc(t('tagline'))}</p><dl class="about-details">${Object.entries(info).filter(([key,value])=>!['version','revision'].includes(key)&&['string','number'].includes(typeof value)).map(([key,value])=>`<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join('')}</dl><div class="info-box">ThreadShelf · MIT</div>`,button('modal-close',t('close'),'','secondary'),'about',true);}
function findInReader(direction=1){const query=$('#readerFindInput')?.value||'';savedFind=query;findDirection=direction;findResult=reader?.find(query,direction)||{current:0,total:0};$('#findCount').textContent=query?t('matches',findResult):'';if($('#readerFindClear'))$('#readerFindClear').hidden=!query;}
function openFind(){if(!state.thread)return;$('#readerSearch').hidden=false;$('#readerFindInput').value=savedFind;$('#readerFindClear').hidden=!savedFind;$('#readerFindInput').focus();$('#readerFindInput').select();}


let clearReadingScope='',clearReadingSourceScope=null;
function confirmClearReading(scope){clearReadingScope=scope;clearReadingSourceScope=activeReadingSource();modal(t('clearReading'),`<p>${esc(t('clearReadingConfirm'))}</p>${readingSourceContext(clearReadingSourceScope,'clearReadingConfirmSource')}<div class="info-box">${esc(t(scope==='positions'?'clearPositions':scope==='bookmarks'?'clearBookmarks':'clearAllReading'))}</div>`,`${button('modal-close',t('cancel'),'','secondary')}${button('clear-reading-confirm',t('remove'),'trash','primary')}`,'clear-reading',true);}
async function clearReading(){reader?.destroy();reader=null;flushPosition();state.reading=normalizeReading(await invoke('reading.save',{key:'',clear:clearReadingScope,sourceScope:clearReadingSourceScope}));closeModal();renderShell();toast(t('done'));}

const actions={...managerActions,
 'workspace-reader':()=>setWorkspace('reader'),'workspace-analytics':()=>setWorkspace('analytics'),
 'mode-local':()=>switchMode('local'),'mode-server':()=>switchMode('server'),
 'refresh':async()=>{++listRequest;await invoke('operation.cancel',{scope:'search'});resetServerSearch();state.page=1;return loadCollections();},'connect':connect,'settings':()=>showSettings(), 'about':showAbout,
 'import-dialog':showImport,'pick-import-files':()=>pickImport('files'),'pick-import-folder':()=>pickImport('folder'),
 'transfer-dialog':showTransfer,'transfer-load':loadTransfer,'transfer-copy':copyTransfer,'transfer-all':()=>{const selected=$$('.transfer-check:checked').length===transferCollections.length;$$('.transfer-check').forEach(el=>el.checked=!selected);updateTransferSelection();},
 'modal-close':closeModal,'reading-dialog':()=>showReading(),'bookmarks-dialog':()=>showReading('bookmarks'),'reading-tab':el=>{readingTab=el.dataset.tab;$$('[data-action="reading-tab"]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.tab===readingTab)));renderReadingEntries();},'reading-open':el=>openReading(Number(el.dataset.index)),'reading-remove':el=>removeReading(Number(el.dataset.index)),
 'import-viewer-icons':async control=>{
  control.disabled=true;
  try{
   const result=await invoke('icons.import');
   if(result.cancelled)return;
   installLocalIconCatalogue(result.rows);
   const status=$('#viewerIconsStatus');
   if(status)status.textContent=t('viewerIconsInstalled',{count:result.rows.length});
   if(state.thread)await showCurrentThread();
  }finally{control.disabled=false;}
 },
 'toggle-thread-header':toggleThreadHeader,
 'open-thread':el=>{const item=displayedSearchEntry(state.files[Number(el.dataset.index)]);if(item)return openThread(item,state.query&&state.searchMode!=='titles'?item:undefined);},
 'page-prev':()=>{state.page=Math.max(1,state.page-1);return loadFiles();},'page-next':()=>{state.page++;return loadFiles();},'load-more':()=>{state.page++;return loadFiles(true);},
 'search-retry':()=>{state.page=state.failedPage||((state.loadedPage||0)+1);return loadFiles(state.settings.listMode==='scroll'&&state.loadedPage>0);},'server-search-setup':showServerSearchSetup,'open-server-support':()=>invoke('app.openServerSupport'),
 'search-toggle':()=>setSearchExpanded(!state.settings.searchPanelExpanded),'source-settings':()=>showSettings('sources'),'manager-settings':()=>showSettings('databaseManager'),
 'cancel-search':async()=>{clearTimeout(searchTimer);await invoke('operation.cancel',{scope:'search'});},
 'clear-search':()=>{$('#archiveSearch').value='';return updateSearch();},'search-run':updateSearch,'search-options':showSearchOptions,'search-apply':()=>applySearchOptions(true),'search-save':()=>applySearchOptions(false),'search-settings':()=>showSettings('searchSettings'),
 'close-thread':closeThread,
 'resume':()=>{const position=state.reading.positions[state.threadKey];if(position)reader.resume(position);else toast(t('noPosition'));},'read-start':()=>reader.start(),
 'find-open':()=>{setWorkspace('reader');openFind();},'find-clear':()=>{$('#readerFindInput').value='';findInReader(1);$('#readerFindInput').focus();},'find-close':()=>{$('#readerSearch').hidden=true;reader.find('',1);},'find-next':()=>findInReader(1),'find-prev':()=>findInReader(-1),
 'export-dialog':showExport,'export-md':()=>doExport('md'),'export-json':()=>doExport('json'),
 'settings-tab':el=>selectSettingsTab(el.dataset.tab),'browse-directory':browseDirectory,'open-data':()=>invoke('app.openData'),
 'search-prepare':()=>runOperation('search.prepare',t('searchPrepare'),()=>invoke('search.prepare')),
 'ollama-delete':el=>confirmDeleteOllama(el.dataset.model),'ollama-delete-confirm':deleteOllamaModel,
 'semantic-status':async()=>{state.searchStatus=await invoke('search.status');renderSemanticStatus();},
 'semantic-setup':()=>runOperation('semantic-setup',t('setupModel'),()=>invoke('semantic.setup')),'semantic-index':()=>runOperation('semantic-index',t('buildIndex'),()=>invoke('semantic.index')),
 'clear-positions':()=>confirmClearReading('positions'),'clear-bookmarks':()=>confirmClearReading('bookmarks'),'clear-reading-all':()=>confirmClearReading('all'),'clear-reading-confirm':()=>clearReading(),
 'ollama-load':loadOllamaModels,'ollama-start':startOllama,'ollama-test':testOllama,'ollama-pull':pullOllamaModel,'ollama-catalog':()=>invoke('external.open',{url:'https://ollama.com/search?c=embedding'}),'cancel-operation':async()=>{if(state.operation?.cancellable===false)return;if(state.operation)state.operation.cancelling=true;renderOperation();await invoke('operation.cancel',{scope:'operation'});}
};
function positionSearchTooltip(){const button=$('#searchHelpButton'),tip=$('#searchHelpTooltip');if(!button||!tip)return;const box=button.getBoundingClientRect(),width=tip.offsetWidth||310,height=tip.offsetHeight||90;tip.style.left=Math.max(12,Math.min(innerWidth-width-12,box.right-width))+'px';tip.style.top=(box.bottom+height+16<innerHeight?box.bottom+7:Math.max(12,box.top-height-7))+'px';}
document.addEventListener('focusin',event=>{if(event.target.id==='searchHelpButton')positionSearchTooltip();});
document.addEventListener('mouseover',event=>{if(event.target.closest('#searchHelpButton'))positionSearchTooltip();});
document.addEventListener('click',event=>{const el=event.target.closest('[data-action]');if(!el||el.disabled)return;const handler=actions[el.dataset.action];if(handler){event.preventDefault();safe(()=>handler(el,event));}});
document.addEventListener('submit',event=>{if(event.target.id==='searchForm'){event.preventDefault();safe(updateSearch);}else if(event.target.id==='readerSearch'){event.preventDefault();findInReader(1);}else if(event.target.id==='settingsForm'){event.preventDefault();safe(applySettings);}});
document.addEventListener('change',event=>{const el=event.target;if(el.id==='collectionSelect')safe(async()=>{++readingRenderRequest;await saveSettings({[mode()==='server'?'serverCollection':'localCollection']:el.value});state.page=1;await loadFiles();});else if(el.id==='listSort')safe(async()=>{await saveSettings({sort:el.value});state.page=1;await loadFiles();});else if(el.id==='searchMethod'){if($('#searchRole'))$('#searchRole').disabled=el.value==='titles';if($('#searchOptionHelp'))$('#searchOptionHelp').textContent=searchMethodHelp(el.value);el.title=searchMethodHelp(el.value);if($('#searchHelpButton')){$('#searchHelpButton').title=searchMethodHelp(el.value);$('#searchHelpButton').setAttribute('aria-label',searchMethodHelp(el.value));$('#searchHelpTooltip').textContent=searchMethodHelp(el.value);}}else if(el.id==='prefUiPalette'||el.id==='prefCodeTheme'){const prefix=el.id==='prefUiPalette'?'palette':'code';const description=t(prefix+'Description_'+el.value);el.title=description;$('#'+el.id+'Description').textContent=description;}else if(el.id==='prefOllamaModel'){++ollamaTestRequest;if($('#ollamaTest'))$('#ollamaTest').disabled=!el.value||ollamaDiscovery?.available===false||!(ollamaDiscovery?.models||[]).some(m=>(typeof m==='string'?m:m.name||m.model)===el.value)&&!(ollamaDiscovery?.details||[]).some(m=>m.name===el.value&&m.embedding==='unknown');if($('#ollamaTestStatus'))$('#ollamaTestStatus').textContent='';}else if(el.classList.contains('transfer-check'))updateTransferSelection();});
document.addEventListener('change',event=>{if(event.target.closest('[data-settings-panel="appearance"]')&&event.target.id!=='prefLanguage')previewAppearance();});
document.addEventListener('input',event=>{const el=event.target;if(el.id==='archiveSearch'){clearTimeout(searchTimer);$('.clear-search').hidden=!el.value;searchTimer=setTimeout(()=>safe(updateSearch),state.searchMode==='ollama'||state.searchMode==='semantic'||state.searchMode==='hybrid'?900:300);}else if(el.id==='prefOllamaUrl'){++ollamaRequest;++ollamaTestRequest;ollamaDiscovery=null;$('#ollamaStart').disabled=true;$('#ollamaTest').disabled=true;$('#ollamaStatus').textContent=t('loadModels');$('#ollamaTestStatus').textContent='';}else if(el.id==='readerFindInput')findInReader(1);else if(el.id==='transferUrl'&&$('#transferCopy')){$('#transferCopy').disabled=true;$('#transferStatus').textContent=t('reloadCollections');}});
document.addEventListener('change',event=>{const el=event.target;if(el.id==='dedupOtherAutomatic'){el.checked=false;if(manager.status?.deduplication?.deleteOtherPromptOnlyAutomatically)safe(()=>saveDedupPreference(false));else confirmDedupAutomatic();}else if(el.id==='dedupReviewCollection'){dedupReview.collectionId=el.value;invalidateDedupReview();}else if(el.id==='dedupReviewOther'){dedupReview.deletePromptOnly=el.checked;invalidateDedupReview();}else if(el.dataset.dedupId){el.checked?dedupReview.selected.add(el.dataset.dedupId):dedupReview.selected.delete(el.dataset.dedupId);const list=$('.dedup-review-list'),top=list?.scrollTop;renderDedupReview();if($('.dedup-review-list'))$('.dedup-review-list').scrollTop=top||0;const control=$$('[data-dedup-id]').find(node=>node.dataset.dedupId===el.dataset.dedupId);control?.focus({preventScroll:true});}else if(el.id==='resourcesCacheEnabled'){safe(()=>updateResources('resources.settings',{enabled:el.checked}));}else if(el.id==='storageProfile'){manager.compressionChoice=el.value;const apply=$('[data-action="storage-convert"]');if(apply)apply.disabled=el.value===manager.status?.storage?.profile||!!state.operation;}else if(el.dataset.managerCollection){el.checked?manager.selectedCollections.add(el.dataset.managerCollection):manager.selectedCollections.delete(el.dataset.managerCollection);renderManager();}else if(el.dataset.managerFile){el.checked?manager.selected.add(el.dataset.managerFile):manager.selected.delete(el.dataset.managerFile);renderManager();}else if(el.id==='managerCollection'||el.id==='managerProvider'){manager[el.id==='managerCollection'?'collectionId':'provider']=el.value;safe(()=>loadManagerFiles());}else if(el.id==='managerDestination')$('#managerNewNameField').hidden=el.value!=='__new__';else if(el.id==='managerMoveFirst')$('#managerDestinationFields').hidden=!el.checked;});
document.addEventListener('toggle',event=>{if(event.target.matches?.('.manager-overview'))manager.overviewOpen=event.target.open;},true);
document.addEventListener('input',event=>{if(event.target.id==='managerCollectionQuery'){const input=event.target,position=input.selectionStart;manager.collectionQuery=input.value;renderManager();$('#managerCollectionQuery')?.focus();$('#managerCollectionQuery')?.setSelectionRange(position,position);}});
document.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&event.target.closest('#managerRoot')&&event.target.tagName!=='BUTTON'){event.preventDefault();if(event.target.id==='managerQuery')safe(managerActions['manager-search']);else if(manager.dialog?.stage==='edit'&&event.target.tagName==='INPUT')safe(nextManagerDialog);return;}
 if(event.key==='Escape'&&manager.dialog&&$('#managerRoot')?.getClientRects().length){event.preventDefault();managerActions['manager-dialog-cancel']();return;}
 if(event.key==='Escape'){if(modalKind){closeModal();event.preventDefault();}else if(!$('#readerSearch')?.hidden){$('#readerSearch').hidden=true;reader?.find('',1);event.preventDefault();}return;}
 if(modalKind&&event.key==='Tab'){const focusable=$$('.modal button:not([disabled]), .modal input:not([disabled]), .modal select:not([disabled]), .modal [tabindex="0"]').filter(el=>el.getClientRects().length);if(!focusable.length)return;const first=focusable[0],last=focusable.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
 if((event.ctrlKey||event.metaKey)&&!event.altKey){if(event.key.toLowerCase()==='f'&&!modalKind){event.preventDefault();setWorkspace('reader');openFind();}else if(event.key.toLowerCase()==='k'&&!modalKind){event.preventDefault();setWorkspace('reader');safe(()=>setSearchExpanded(true,true));}else if(event.key===','){event.preventDefault();showSettings();}else if(event.key.toLowerCase()==='o'){event.preventDefault();showImport();}}
});
window.addEventListener('beforeunload',()=>{flushPosition();tts.detach();});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(modalKind==='settings')previewAppearance();else applyTheme();});
async function boot(){
 state.settings={...state.settings,...startupAppearance(bridge?.startupAppearance)};t=translator(state.settings.language);applyTheme();showStartupLoader($('#app'),state.settings.language);
 if(!bridge?.invoke){$('#app').innerHTML=`<div class="app-loading"><p>${esc(t('desktopOnly'))}</p></div>`;$('#app').setAttribute('aria-busy','false');return;}
 try{if(bridge.capabilities?.localIconCatalogue)installLocalIconCatalogue(await invoke('icons.read'));const data=await invoke('bootstrap');state.settings={...state.settings,...data.settings};state.reading=normalizeReading(data.reading);state.holidayStatus=data.holidayStatus||null;state.dataDir=data.dataDir;state.version=data.version||'1.5.0';state.revision=Number(data.revision)||0;state.searchStatus=data.searchStatus||{};state.resources=data.resources||null;restoreSearchPreferences();t=translator(state.settings.language);applyTheme();await tts.init().catch(error=>{tts.config.warning=error.message;});renderShell();bridge.onProgress?.(progress=>{analytics?.progress(progress);receiveSearchProgress(progress);if(!state.operation){if(progress.operation==='search'&&state.loading)setStatus(progress.message||t('searchBusy'));return;}const progressOperation=({import:'import.paths','server-import':'server.import','semantic-setup':'semantic.setup','semantic-index':'semantic.index'})[progress.operation]||progress.operation;if(/^(?:manager\.dedup\.|import\.paths$|server\.import$)/.test(state.operation.operation)&&progressOperation&&progressOperation!==state.operation.operation)return;state.operation={...state.operation,...progress,operation:state.operation.operation};if(/^manager\.dedup\./.test(state.operation.operation))dedupReview.progress={...state.operation};renderOperation();});bridge.onMenu?.(action=>{const map={settings:'settings',preferences:'settings',import:'import-dialog',open:'import-dialog',about:'about',find:'find-open'};const handler=actions[map[action]||action];if(handler)safe(()=>handler());});await loadCollections();}
 catch(error){$('#app').innerHTML=`<div class="welcome"><div class="welcome-inner"><h1>${esc(t('error'))}</h1><p>${esc(error.message||error)}</p>${button('boot-retry',t('retry'),'refresh','primary')}</div></div>`;$('#app').setAttribute('aria-busy','false');actions['boot-retry']=boot;}
}
boot();

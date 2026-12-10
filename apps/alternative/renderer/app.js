(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths = {
    filters:'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-8 0v6',
    library:'M4 4h4v16H4zM11 4h4v16h-4zM18 5l3-1 4 15-3 1z',
    pin:'m9 3 6 0-1 5 4 4v2h-5v7l-1-2-1 2v-7H6v-2l4-4z',
    clock:'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    settings:'m9 3-1 3-3 1-2 3 2 2-1 3 2 3 3-1 2 3h3l1-3 3-1 2-3-2-2 1-3-2-3-3 1-2-3zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    chevron:'m9 6 6 6-6 6',search:'M17 17l4 4M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0',
    bookmark:'M6 3h12v18l-6-4-6 4z',plus:'M12 5v14M5 12h14',arrow:'M4 12h15m-6-6 6 6-6 6',
    left:'m14 6-6 6 6 6',right:'m10 6 6 6-6 6',up:'m6 14 6-6 6 6',down:'m6 10 6 6 6-6',
    panel:'M3 4h18v16H3zM9 4v16',copy:'M8 8h12v13H8zM16 8V3H3v13h5',
    download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',outline:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1',
    expand:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',close:'m6 6 12 12M18 6 6 18',
    server:'M3 3h18v7H3zM3 14h18v7H3zM7 6.5h1M7 17.5h1M12 6.5h5M12 17.5h5',
    book:'M12 5C8 2 4 3 2 4v16c3-2 7-1 10 1 3-2 7-3 10-1V4c-2-1-6-2-10 1zM12 5v16',
    type:'M3 5h14M10 5v16M6 21h8m2-7h7m-3-3v10',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    check:'m5 12 4 4L20 5',calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',messages:'M3 4h18v13H9l-6 4z'
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name] || paths.book}"/></svg>`;
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  const desktop = !!(window.alternative && window.alternative.request);
  const bridge = window.alternative;
  const defaults = {version:1,serverUrl:'http://localhost:3000',theme:'system',fontSize:16,lineWidth:'comfortable',showReasoning:false,hideIntermediateJson:false,codeWrap:false,codeLineNumbers:false,imageMode:'click',htmlPreviewExternal:true,pins:[],savedSearches:[],recent:[],positions:{},collection:''};
  let state = {...defaults};
  let stateInitialized=false, stateWritable=false;
  const ui = {demo:false,connected:false,collections:[],collection:'',view:'library',q:'',mode:'exact',role:'',sort:'updated',offset:0,offsets:[],items:[],hasMore:false,nextOffset:0,total:0,totalKnown:true,thread:null,row:null,rendered:null,cleanup:null,listToken:0,threadToken:0,connectToken:0,findHits:[],findIndex:-1,focus:false};
  let demoAdapter, saveTimer, positionTimer, toastTimer, findTimer;
  let saveQueue = Promise.resolve(), stateErrorShown = false;
  const browserStorageKey = 'threadshelf-local-alternative.demo.v1';
  function scope(){return ui.demo ? 'demo://workspace' : state.serverUrl;}
  function identity(row){return JSON.stringify([row.collection||ui.collection,row.sourceFile||'',row.conversationKey||row.id||'']);}
  function scopedKey(row){return JSON.stringify([scope(),row.collection||ui.collection,row.sourceFile||'',row.conversationKey||row.id||'']);}
  function compactRow(row){const out={};for(const key of ['id','collection','sourceFile','conversationKey','turnIndex','role','provider','date','lastTurnAt','turnCount'])if(row[key]!==undefined)out[key]=row[key];out.title=String(row.title||'Untitled conversation').slice(0,500);out.excerpt=cleanExcerpt(window.TSAVisibility.visibleExcerpt(row)).slice(0,400);return out;}
  const visibilityCache=new Map();
  function rememberVisibility(row,thread){
    const messages=Array.isArray(thread.turns||thread.messages)?window.TSAVisibility.normalizeSearchTurns(thread.turns||thread.messages):window.TSAContent.normalize(thread);
    const key=scopedKey(row),classification=window.TSAVisibility.classifyMessages(messages);
    visibilityCache.delete(key);visibilityCache.set(key,classification);
    while(visibilityCache.size>256)visibilityCache.delete(visibilityCache.keys().next().value);
    if(ui.filterPage&&ui.pageToken===ui.listToken)ui.rawItems.forEach((item,index)=>{if(scopedKey(item)===key)ui.searchDecisions[index]=window.TSAVisibility.searchDecision(item,classification);});
    return classification;
  }
  function viewDate(row){return row.lastTurnAt||row.date;}
  function viewCount(row){return row.turnCount;}
  function viewExcerpt(row){return window.TSAVisibility.visibleExcerpt(row);}
  function cachedSearchDecisions(rows){
    const unknown=()=>({emptyHidden:false,intermediateHidden:false,classified:false});
    return rows.map(row=>window.TSAVisibility.searchDecision(row,visibilityCache.get(scopedKey(row)))||unknown());
  }
  async function classifySearchPage(rows,decisions){
    const missing=[];
    rows.forEach((row,index)=>{
      const position=Object.hasOwn(row,'sourceTurnPosition')?row.sourceTurnPosition:row.turnIndex;
      if(!Number.isSafeInteger(position)||position<0)return;
      if(row.role&&!['ai','assistant','thinking','reasoning','analysis'].includes(row.role))return;
      if(!decisions[index].classified)missing.push(index);
    });
    if(!missing.length)return decisions;
    if(ui.demo){
      const pending=new Map();
      await Promise.all(missing.map(async index=>{
        const row=rows[index],key=scopedKey(row);
        if(!pending.has(key))pending.set(key,request('thread',{id:row.id,collection:row.collection,sourceFile:row.sourceFile,conversationKey:row.conversationKey}).then(thread=>rememberVisibility(row,thread)).catch(()=>null));
        decisions[index]=window.TSAVisibility.searchDecision(row,await pending.get(key));
      }));
    }else{
      const hits=missing.map(index=>{const row=rows[index];return Object.fromEntries(['id','collection','sourceFile','conversationKey','turnIndex','sourceTurnPosition','role'].filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]]));});
      try{const result=await request('searchVisibility',{hits});if(Array.isArray(result?.decisions)&&result.decisions.length===hits.length)missing.forEach((index,at)=>{const d=result.decisions[at];if(d&&typeof d.emptyHidden==='boolean'&&typeof d.intermediateHidden==='boolean'&&typeof d.classified==='boolean')decisions[index]=d;});}catch{/* Unknown source visibility remains visible; ordinary search results are retained. */}
    }
    return decisions;
  }
  function applyListVisibility(){
    ui.items=(ui.rawItems||[]).flatMap((row,index)=>{
      const decision=ui.filterPage&&ui.searchDecisions?.[index];
      if(decision?.classified&&(decision.emptyHidden||state.hideIntermediateJson&&decision.intermediateHidden))return [];
      return [{...row,...(decision?.classified&&Number.isSafeInteger(decision.turnIndex)?{turnIndex:decision.turnIndex}:{}),excerpt:window.TSAVisibility.visibleExcerpt(row)}];
    });
    renderList();
  }
  function sameRow(a,b){return !!a&&!!b&&identity(a)===identity(b);}
  function owned(item){return item.serverUrl===scope();}
  function toast(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
  function errorMessage(error){return error&&error.message ? error.message : String(error||'An unexpected error occurred.');}
  function save(){if(!stateInitialized||!stateWritable)return;clearTimeout(saveTimer);saveTimer=setTimeout(persist,180);}
  function persist(){if(!stateInitialized||!stateWritable)return Promise.resolve(false);clearTimeout(saveTimer);const snapshot=JSON.parse(JSON.stringify(state));saveQueue=saveQueue.then(async()=>{try{if(desktop)await bridge.saveState(snapshot);else localStorage.setItem(browserStorageKey,JSON.stringify(snapshot));}catch(error){if(!stateErrorShown){stateErrorShown=true;toast('Your preferences could not be saved: '+errorMessage(error));}}});return saveQueue;}
  function applyAppearance(){let theme=state.theme;if(theme==='system')theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=theme;document.documentElement.style.setProperty('--reader-size',state.fontSize+'px');document.documentElement.style.setProperty('--reader-width',({compact:640,comfortable:820,wide:1040}[state.lineWidth]||820)+'px');document.querySelectorAll('#theme-choices [data-theme]').forEach(el=>{const active=el.dataset.theme===state.theme;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active));});$('font-size').value=state.fontSize;$('font-size-label').textContent=state.fontSize+' px';$('line-width').value=state.lineWidth;$('show-reasoning').checked=state.showReasoning;$('hide-intermediate-json').checked=state.hideIntermediateJson;$('image-mode').value=state.imageMode;$('html-preview-external').checked=state.htmlPreviewExternal;$('code-wrap').checked=state.codeWrap;$('code-line-numbers').checked=state.codeLineNumbers;}
  function showDialog(id){ui.cleanup?.closeHtmlPreviews?.();const dialog=$(id);if(!dialog.open)dialog.showModal();}
  function showConnection(){ $('server-url').value=state.serverUrl; $('connect-error').hidden=true;showDialog('connect-dialog');setTimeout(()=>$('server-url').focus(),20);}
  function formatDate(value,short){const ms=window.TSAVisibility.timestampMillis(value);if(ms===null)return '';const date=new Date(ms);return new Intl.DateTimeFormat(undefined,short?{month:'short',day:'numeric'}:{year:'numeric',month:'long',day:'numeric'}).format(date);}
  function cleanExcerpt(value){return String(value||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();}
  function highlightExcerpt(value){const text=cleanExcerpt(value);if(!ui.q.trim())return esc(text);const lower=text.toLocaleLowerCase(),q=ui.q.trim().toLocaleLowerCase();const at=lower.indexOf(q);if(at<0)return esc(text);return esc(text.slice(0,at))+'<mark>'+esc(text.slice(at,at+q.length))+'</mark>'+esc(text.slice(at+q.length));}
  function updateConnection(){ $('connection-label').textContent=ui.demo?'Demo workspace':ui.connected?'Connected to ThreadShelf':'Connect your server';$('connection-detail').textContent=ui.demo?'Built-in archive · '+(window.TSADemo&&window.TSADemo.threads?window.TSADemo.threads.length:0)+' conversations':ui.connected?state.serverUrl:'Your conversations, your space';$('status-dot').classList.toggle('online',ui.connected);$('demo-banner').hidden=!ui.demo;$('connection-button').title=ui.demo?'Connect to your own ThreadShelf server':state.serverUrl;$('leave-demo').textContent=desktop?'Connect a server ↗':'About this demo ↗';}
  function setCollections(response){const list=response&&response.collections||[];ui.collections=list.map(c=>typeof c==='string'?{name:c}:c).filter(c=>c&&typeof c.name==='string');if(!ui.collections.some(c=>c.name==='all'))ui.collections.unshift({name:'all',count:Number.isFinite(response.total)?response.total:undefined});const names=ui.collections.map(c=>c.name);const desired=ui.demo?'all':state.collection||'all';ui.collection=names.includes(desired)?desired:(names[0]||'');$('collection-select').innerHTML=ui.collections.length?ui.collections.map(c=>`<option value="${esc(c.name)}">${c.name==='all'?'All collections':esc(c.name)}${Number.isFinite(c.count)?` (${c.count})`:''}</option>`).join(''):'<option value="">No collections found</option>';$('collection-select').value=ui.collection;if(!ui.demo){state.collection=ui.collection;save();}}
  function resetPaging(){ui.offset=0;ui.offsets=[];ui.filteredSearch=false;}
  function clearThread(){window.TSATTS?.cancel();rememberPosition();ui.threadToken++;if(ui.cleanup){ui.cleanup();ui.cleanup=null;}ui.row=null;ui.thread=null;ui.rendered=null;$('thread-view').hidden=true;$('welcome').hidden=false;$('reader-loading').hidden=true;$('thread-content').innerHTML='';$('reader-scroll').scrollTop=0;$('breadcrumb').textContent='A different perspective';$('reader-status-text').textContent='Your archive, thoughtfully revisited.';$('reading-progress').textContent='';document.querySelectorAll('.thread-action').forEach(b=>b.disabled=true);$('pin-thread').classList.remove('active');$('pin-thread').setAttribute('aria-label','Pin conversation');closeFind();toggleOutline(false);}
  async function request(method,args){return ui.demo?demoAdapter.request(method,args):bridge.request(method,args);}
  async function connect(url){const token=++ui.connectToken;$('connect-error').hidden=true;$('connect-submit').disabled=true;$('connect-submit').textContent='Connecting…';try{if(!desktop)throw new Error('This HTML file is a self-contained offline demo. Use the Windows or Linux desktop application to connect to a ThreadShelf server.');const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))throw new Error('Use an http:// or https:// server address.');const response=await bridge.connect(url);if(token!==ui.connectToken)return;rememberPosition();ui.listToken++;ui.threadToken++;clearThread();ui.demo=false;ui.connected=true;state.serverUrl=(response.serverUrl||url).replace(/\/+$/,'');ui.q='';$('search-input').value='';ui.view='library';setCollections(response);updateConnection();resetPaging();updateView();save();$('connect-dialog').close();await loadList();toast('Connected to your ThreadShelf archive.');}catch(error){if(token!==ui.connectToken)return;$('connect-error').textContent=errorMessage(error);$('connect-error').hidden=false;}finally{if(token===ui.connectToken){$('connect-submit').disabled=false;$('connect-submit').innerHTML='Connect server <span aria-hidden="true">→</span>';}}}
  async function startDemo(){ui.connectToken++;rememberPosition();ui.listToken++;ui.threadToken++;clearThread();demoAdapter=window.TSADemo.create();ui.demo=true;ui.connected=true;ui.q='';ui.mode='exact';ui.view='library';ui.role='';ui.sort='updated';$('search-input').value='';$('role-select').value='';$('sort-select').value='updated';setCollections(await demoAdapter.request('collections'));updateConnection();resetPaging();updateView();if($('connect-dialog').open)$('connect-dialog').close();$('connect-submit').disabled=false;$('connect-submit').innerHTML='Connect server <span aria-hidden="true">→</span>';await loadList();const initialGuide=ui.items.find(item=>item.conversationKey==='guide-start-here'||item.id==='guide-start-here');if(initialGuide||ui.items.length)await openThread(initialGuide||ui.items[0],{fromStart:!!initialGuide});}
  function updateView(){document.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===ui.view;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});$('view-heading').textContent={library:'Library',pins:'Pins',recent:'Recent'}[ui.view];$('search-input').placeholder=ui.view==='library'?'Search your conversations…':ui.view==='pins'?'Filter pinned conversations…':'Filter recent conversations…';document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===ui.mode);b.setAttribute('aria-pressed',String(b.dataset.mode===ui.mode));b.disabled=ui.view!=='library';});$('role-select').disabled=ui.view!=='library'||!ui.q;$('role-select').value=ui.q?ui.role:'';$('sort-select').disabled=ui.view==='recent'||(ui.view==='library'&&!!ui.q);$('sort-select').value=ui.view==='library'&&ui.q?'relevance':ui.sort;$('save-search-button').disabled=ui.view!=='library';updateFilterSummary();}
  function updateFilterSummary(){const parts=[ui.collection&&ui.collection!=='all'?ui.collection:'All collections'];let active=ui.collection&&ui.collection!=='all'?1:0;if(ui.view==='library'&&ui.q&&ui.role){parts.push(ui.role==='user'?'Your prompts':'Responses');active++;}if(ui.view==='library'&&ui.q){parts.push('Server result order');}else if(ui.view==='recent'){parts.push('Last opened');}else if(ui.sort!=='updated'){parts.push({oldest:'Oldest first',title:'Title A–Z',length:'Longest first'}[ui.sort]||ui.sort);active++;}const summary=parts.join(' · ');$('filter-summary').textContent=summary;$('filter-summary').title=summary;$('filter-count').textContent=active;$('filter-count').hidden=!active;$('toggle-filters').classList.toggle('has-filters',active>0);$('toggle-filters').setAttribute('aria-label',`Filters${active?`, ${active} active`:''}: ${summary}`);}
  function toggleFilters(force){const show=typeof force==='boolean'?force:$('filter-panel').hidden;$('filter-panel').hidden=!show;$('toggle-filters').setAttribute('aria-expanded',String(show));}
  async function loadList(){
    updateView();const token=++ui.listToken,collection=ui.collection,filtered=ui.view==='library'&&!!ui.q;
    if(ui.classifyingToken){ui.classifyingToken=null;if(desktop)void bridge.request('cancelVisibility',{}).catch(()=>{});}
    $('reset-search').hidden=!ui.q;$('results-notice').hidden=true;$('previous-page').disabled=true;$('next-page').disabled=true;
    if(!ui.connected){ui.items=[];ui.rawItems=[];$('results-count').textContent='Ready when you are';$('results-list').innerHTML=`<div class="results-empty">${icon('book')}<strong>Your archive starts here.</strong>Connect a ThreadShelf server or explore the fictional demo.</div>`;$('page-label').textContent='Library';return;}
    if(!collection){ui.items=[];ui.rawItems=[];$('results-count').textContent='No collections';$('results-list').innerHTML='<div class="results-empty"><strong>No collections found.</strong>Add a conversation export to your ThreadShelf server, then reconnect.</div>';$('page-label').textContent='Library';return;}
    $('results-count').textContent='Loading…';$('results-list').setAttribute('aria-busy','true');
    try{
      let response;
      if(ui.view==='library')response=await request(ui.q?'search':'browse',{collection:collection||'all',q:ui.q,mode:ui.mode==='exact'?'keyword':'semantic',role:ui.q?ui.role:'',sort:ui.sort,offset:ui.offset,limit:30});
      else{
        let items=(ui.view==='pins'?state.pins:state.recent).filter(owned).filter(item=>collection==='all'||item.collection===collection).map(item=>({...item}));
        if(ui.q){const q=ui.q.toLocaleLowerCase();items=items.filter(item=>(item.title+' '+viewExcerpt(item)).toLocaleLowerCase().includes(q));}
        items.sort((a,b)=>ui.view==='recent'?(b.lastOpened||0)-(a.lastOpened||0):ui.sort==='title'?a.title.localeCompare(b.title):ui.sort==='oldest'?(new Date(viewDate(a)||0)-new Date(viewDate(b)||0)):ui.sort==='length'?(viewCount(b)??-1)-(viewCount(a)??-1):(b.pinnedAt||0)-(a.pinnedAt||0));
        response={items:items.slice(ui.offset,ui.offset+30),total:items.length,totalKnown:true,hasMore:ui.offset+30<items.length,nextOffset:ui.offset+30,notice:ui.q?'Filtering saved conversation titles and excerpts in this collection.':''};
      }
      if(token!==ui.listToken)return;
      const received=Array.isArray(response.items)?response.items:[];
      const decisions=filtered?cachedSearchDecisions(received):[];
      ui.rawItems=received;ui.receivedCount=received.length;ui.searchDecisions=decisions;ui.filterPage=filtered;ui.pageToken=token;
      ui.hasMore=!!response.hasMore;ui.nextOffset=Number.isFinite(response.nextOffset)?response.nextOffset:ui.offset+received.length;
      ui.total=Number.isFinite(response.total)?response.total:received.length;ui.totalKnown=response.totalKnown!==false;ui.notice=response.notice||'';
      applyListVisibility();
      if(ui.notice){$('results-notice').textContent=ui.notice;$('results-notice').hidden=false;}
      if(filtered&&decisions.some(decision=>!decision.classified)){
        ui.classifyingToken=token;
        void classifySearchPage(received,decisions.slice()).then(classified=>{
          if(token!==ui.listToken||token!==ui.pageToken)return;
          ui.searchDecisions=classified.map((decision,index)=>decision.classified?decision:ui.searchDecisions[index]);applyListVisibility();
        }).catch(()=>{/* Unavailable sources retain their original returned rows. */}).finally(()=>{if(ui.classifyingToken===token)ui.classifyingToken=null;});
      }
    }catch(error){
      if(token!==ui.listToken)return;ui.items=[];ui.rawItems=[];ui.hasMore=false;$('results-count').textContent='Could not load conversations';
      $('results-list').innerHTML=`<div class="results-empty"><strong>Something needs attention.</strong>${esc(errorMessage(error))}<p><button class="secondary-button" data-retry>Try again</button></p></div>`;$('page-label').textContent='Connection issue';
    }finally{if(token===ui.listToken)$('results-list').removeAttribute('aria-busy');}
  }
  function renderList(){const pageCount=ui.filterPage?(ui.receivedCount||0):ui.items.length;const countText=ui.totalKnown?`${ui.total.toLocaleString()} ${ui.q?'match'+(ui.total===1?'':'es'):'conversation'+(ui.total===1?'':'s')}`:`${(ui.receivedCount||0).toLocaleString()} matches returned`;$('results-count').textContent=countText;$('page-label').textContent=ui.totalKnown&&ui.total>0&&(ui.total>30||ui.filterPage)?`${ui.offset+1}–${Math.min(ui.offset+(ui.receivedCount||0),ui.total)} of ${ui.total}`:pageCount?`${ui.view==='library'?'Collection':ui.view==='pins'?'Pinned':'Recent'} · ${pageCount} ${ui.filterPage?'returned':'shown'}`:'No results';$('previous-page').disabled=!ui.offsets.length;$('next-page').disabled=!ui.hasMore;if(!ui.items.length){const headings={library:ui.q?(ui.receivedCount?'No visible matches on this page.':'No matches this time.'):'This collection is empty.',pins:'Keep a good conversation close.',recent:'Your reading trail starts here.'};const body={library:ui.q?(ui.receivedCount?'Hidden responses are omitted from this page. The original search total and page navigation are unchanged.':'Try a shorter phrase, change the role filter, or explore another collection.'):'Choose another collection or add an export to your server.',pins:'Use the pin above any conversation. Pins are saved for this server and collection.',recent:'Open a conversation to save it here, along with your reading position.'};$('results-list').innerHTML=`<div class="results-empty">${icon(ui.view==='pins'?'pin':ui.view==='recent'?'clock':'search')}<strong>${headings[ui.view]}</strong>${body[ui.view]}</div>`;return;}$('results-list').innerHTML=ui.items.map((row,index)=>{const pinned=state.pins.some(p=>owned(p)&&sameRow(p,row));const provider=row.provider||row.role||'Conversation';const date=formatDate(viewDate(row),true);return `<button class="result-card${sameRow(row,ui.row)?' selected':''}" data-result="${index}"${sameRow(row,ui.row)?' aria-current="true"':''}><h3 class="result-title">${esc(row.title||'Untitled conversation')}</h3><p class="result-excerpt">${highlightExcerpt(viewExcerpt(row)||'Open the complete conversation.')}</p><div class="result-meta"><span class="provider-dot"></span><span>${esc(provider)}</span>${viewCount(row)!=null?`<span>· ${esc(viewCount(row))} messages</span>`:''}${pinned?icon('pin'):''}<span class="result-date">${esc(date)}</span></div></button>`;}).join('');}
  async function openThread(row,options={}){window.TSATTS?.cancel();toggleFilters(false);rememberPosition();ui.keepSavedPosition=false;const token=++ui.threadToken;ui.row={...row,collection:row.collection||ui.collection};$('welcome').hidden=true;$('thread-view').hidden=true;$('reader-loading').hidden=false;$('breadcrumb').textContent=row.collection||ui.collection;document.querySelectorAll('.thread-action').forEach(b=>b.disabled=true);closeFind();if(ui.cleanup){ui.cleanup();ui.cleanup=null;}renderList();try{const thread=await request('thread',{...row,collection:row.collection||ui.collection});if(token!==ui.threadToken)return;ui.thread=thread;const classification=rememberVisibility(ui.row,thread);if(ui.pageToken===ui.listToken)applyListVisibility();const summary=window.TSAVisibility.summarizeMessages(window.TSAContent.normalize(thread));ui.row.excerpt=window.TSAVisibility.visibleExcerpt(ui.row,summary);for(const saved of [...state.pins,...state.recent])if(owned(saved)&&sameRow(saved,ui.row))saved.excerpt=window.TSAVisibility.visibleExcerpt(saved,summary);renderThread();const existing=state.recent.find(r=>owned(r)&&sameRow(r,ui.row));const recent={...compactRow(ui.row),serverUrl:scope(),lastOpened:Date.now()};if(existing)state.recent=state.recent.filter(r=>r!==existing);state.recent.unshift(recent);state.recent=state.recent.slice(0,100);save();if(ui.cleanup&&ui.cleanup.ready)await ui.cleanup.ready;if(token!==ui.threadToken)return;const matching=!options.fromStart&&ui.view==='library'&&ui.q?window.TSAVisibility.searchTarget(row,classification,ui.rendered.messages):null;if(matching){const target=document.getElementById(matching.id);if(target)target.scrollIntoView({block:'start'});}else{const position=state.positions[scopedKey(row)];$('reader-scroll').scrollTop=!options.fromStart&&position?(Number(position.top)||0):0;if(!options.fromStart&&position?.turnIndex!=null){ui.keepSavedPosition=true;restoreVisibleAnchor(position);}}updateProgress();if(matchMedia('(max-width:760px)').matches)$('app').classList.add('shelf-hidden');if(ui.view==='recent')await loadList();}catch(error){if(token!==ui.threadToken)return;ui.thread=null;$('thread-view').hidden=false;$('thread-title').textContent=row.title||'Conversation';$('thread-kicker').textContent='UNABLE TO OPEN';$('thread-meta').textContent='';$('thread-content').innerHTML=`<div class="results-empty"><strong>The conversation could not be loaded.</strong>${esc(errorMessage(error))}<p><button class="secondary-button" id="retry-thread">Try again</button></p></div>`;$('retry-thread').addEventListener('click',()=>openThread(row));$('reader-status-text').textContent='Conversation unavailable';$('pin-thread').disabled=!state.pins.some(item=>owned(item)&&sameRow(item,ui.row));updatePin();}finally{if(token===ui.threadToken)$('reader-loading').hidden=true;}}
  function renderThread(){if(!ui.thread)return;const anchor=captureVisibleAnchor();const top=$('reader-scroll').scrollTop;if(ui.cleanup)ui.cleanup();ui.rendered=window.TSAContent.renderThread(ui.thread,{query:ui.q,showReasoning:state.showReasoning,hideIntermediateJson:state.hideIntermediateJson});$('thread-content').innerHTML=ui.rendered.html;window.TSATTS?.attach({sourceId:scopedKey(ui.row),messages:ui.rendered.messages});$('thread-title').textContent=ui.thread.title||ui.row.title||'Untitled conversation';$('thread-kicker').textContent=[ui.row.collection||ui.collection,ui.row.provider].filter(Boolean).join(' / ');const metrics=ui.rendered.metrics||{},date=formatDate(viewDate(ui.row));$('thread-meta').innerHTML=[date?`<span>${icon('calendar')}${esc(date)}</span>`:'',`<span>${icon('messages')}${metrics.messages||ui.rendered.messages.length} messages</span>`,`<span>${icon('clock')}${metrics.readingMinutes||1} min read</span>`].join('');$('welcome').hidden=true;$('thread-view').hidden=false;document.querySelectorAll('.thread-action').forEach(b=>b.disabled=false);ui.cleanup=window.TSAContent.bind($('thread-content'),{copy:copyText,openExternal:openExternal,imageMode:state.imageMode,htmlPreviewExternal:state.htmlPreviewExternal,codeWrap:state.codeWrap,codeLineNumbers:state.codeLineNumbers});renderOutline();updatePin();$('reader-scroll').scrollTop=top;if(anchor)restoreVisibleAnchor(anchor);$('reader-status-text').textContent=ui.demo?(String(ui.row.conversationKey||ui.row.id).startsWith('guide-')?'Built-in guide · Claude':'Sample conversation'):'Reading from '+(ui.row.collection||ui.collection);if(!$('find-bar').hidden)runFind();}
  function renderOutline(){const outlines=ui.rendered.outline||[],metrics=ui.rendered.metrics||{};$('outline-summary').textContent=`${outlines.length} prompt${outlines.length===1?'':'s'} · jump to a question`;$('outline-list').innerHTML=outlines.length?outlines.map((entry,index)=>`<button class="outline-item" data-target="${esc(entry.id)}"><span class="outline-number">${String(index+1).padStart(2,'0')}</span><span class="outline-label">${esc(entry.label||'Prompt '+(index+1))}</span></button>`).join(''):'<p class="outline-caption">No user prompts are present in this conversation.</p>';$('reading-insights').innerHTML=`<h3>AT A GLANCE</h3><div class="insight-line"><span>Your prompts</span><strong>${metrics.user||0}</strong></div><div class="insight-line"><span>Responses</span><strong>${metrics.assistant||0}</strong></div><div class="insight-line"><span>Words</span><strong>${Number(metrics.words||0).toLocaleString()}</strong></div><div class="insight-line"><span>Estimated reading</span><strong>${metrics.readingMinutes||1} min</strong></div>`;}
  function toggleOutline(force){const show=typeof force==='boolean'?force:$('outline-pane').hidden;if(show&&!ui.thread)return;$('outline-pane').hidden=!show;$('toggle-outline').setAttribute('aria-pressed',String(show));$('toggle-outline').title=show?'Hide conversation outline':'Show conversation outline';$('toggle-outline').setAttribute('aria-label',$('toggle-outline').title);}
  function updatePin(){const pinned=ui.row&&state.pins.some(item=>owned(item)&&sameRow(item,ui.row));$('pin-thread').classList.toggle('active',!!pinned);$('pin-thread').setAttribute('aria-pressed',String(!!pinned));$('pin-thread').title=pinned?'Unpin conversation':'Pin conversation';$('pin-thread').setAttribute('aria-label',$('pin-thread').title);}
  function togglePin(){if(!ui.row)return;const index=state.pins.findIndex(item=>owned(item)&&sameRow(item,ui.row));if(index>=0){state.pins.splice(index,1);toast('Conversation unpinned.');}else{if(!ui.thread)return;if(state.pins.length>=500){toast('Your 500-pin limit is reached. Unpin a conversation to add another.');return;}state.pins.push({...compactRow(ui.row),serverUrl:scope(),pinnedAt:Date.now()});toast('Conversation pinned for later.');}save();updatePin();if(!ui.thread)$('pin-thread').disabled=true;if(ui.view==='pins')loadList();else renderList();}
  function captureVisibleAnchor(){
    if(!ui.rendered)return null;
    const scroll=$('reader-scroll'),top=scroll.getBoundingClientRect().top;
    const nodes=[...$('thread-content').querySelectorAll('.tsa-message')];
    const node=nodes.find(item=>item.getBoundingClientRect().bottom>top+16)||nodes.at(-1);
    if(!node)return null;
    return {turnIndex:Number(node.dataset.turnIndex),role:node.dataset.role,offset:node.getBoundingClientRect().top-top};
  }
  function visibleTarget(turnIndex,role){
    const all=window.TSAContent.normalize(ui.thread),shown=ui.rendered?.messages||[];
    const index=all.findIndex(message=>message.turnIndex===Number(turnIndex)&&(!role||message.role===role||message.sourceRole===role));
    const visible=new Set(shown.map(message=>message.id));
    if(index<0)return null;
    return all.slice(index).find(message=>visible.has(message.id))||all.slice(0,index).reverse().find(message=>visible.has(message.id))||null;
  }
  function restoreVisibleAnchor(anchor){
    const target=visibleTarget(anchor.turnIndex,anchor.role),node=target&&document.getElementById(target.id);
    if(!node)return false;
    const scroll=$('reader-scroll'),same=target.turnIndex===anchor.turnIndex&&(target.role===anchor.role||target.sourceRole===anchor.role);
    scroll.scrollTop+=node.getBoundingClientRect().top-scroll.getBoundingClientRect().top-(same?Number(anchor.offset)||0:16);
    return true;
  }
  function rememberPosition(){if(ui.keepSavedPosition)return;if(!ui.row||!ui.thread||$('thread-view').hidden)return;const scroll=$('reader-scroll');state.positions[scopedKey(ui.row)]={...captureVisibleAnchor(),top:scroll.scrollTop,progress:scroll.scrollHeight>scroll.clientHeight?scroll.scrollTop/(scroll.scrollHeight-scroll.clientHeight):1,updatedAt:Date.now()};const keys=Object.keys(state.positions);if(keys.length>1000){keys.sort((a,b)=>(state.positions[a].updatedAt||0)-(state.positions[b].updatedAt||0));keys.slice(0,keys.length-1000).forEach(key=>delete state.positions[key]);}save();}
  function updateProgress(){if(!ui.thread){$('reading-progress').textContent='';return;}const el=$('reader-scroll');const percent=el.scrollHeight<=el.clientHeight?100:Math.round(el.scrollTop/(el.scrollHeight-el.clientHeight)*100);$('reading-progress').textContent=Math.min(100,Math.max(0,percent))+'% read';}
  function clearFindMarks(){document.querySelectorAll('#thread-content mark.in-thread-match').forEach(mark=>{const parent=mark.parentNode;mark.replaceWith(document.createTextNode(mark.textContent));if(parent)parent.normalize();});ui.findHits=[];ui.findIndex=-1;}
  function runFind(){
    clearFindMarks();
    const query=$('find-input').value.trim();
    if(query&&ui.thread)ui.findHits=window.TSAContent.markMatches($('thread-content'),query,'in-thread-match');
    if(ui.findHits.length)selectFind(0);
    else{$('find-count').textContent='0 matches';$('find-prev').disabled=true;$('find-next').disabled=true;}
  }
  function selectFind(index){
    if(!ui.findHits.length)return;
    ui.findHits.forEach(group=>group.forEach(mark=>mark.classList.remove('current')));
    ui.findIndex=(index+ui.findHits.length)%ui.findHits.length;
    const group=ui.findHits[ui.findIndex],current=group[0];
    group.forEach(mark=>mark.classList.add('current'));
    for(let p=current.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
    current.scrollIntoView({block:'center'});
    $('find-count').textContent=`${ui.findIndex+1} / ${ui.findHits.length}`;
    $('find-prev').disabled=false;$('find-next').disabled=false;
  }
  function showFind(){if(!ui.thread)return;$('find-bar').hidden=false;$('find-input').focus();$('find-input').select();}
  function closeFind(){clearTimeout(findTimer);clearFindMarks();$('find-bar').hidden=true;$('find-input').value='';$('find-count').textContent='0 matches';}
  async function copyText(text){try{if(desktop)await bridge.copy(String(text));else if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(String(text));else{const area=document.createElement('textarea');area.value=String(text);area.setAttribute('readonly','');area.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(area);area.select();const ok=document.execCommand('copy');area.remove();if(!ok)throw new Error('Clipboard access was denied.');}toast('Copied to clipboard.');return true;}catch(error){toast('Could not copy: '+errorMessage(error));return false;}}
  function bundledDemoRecords(){return window.TSADemo&&Array.isArray(window.TSADemo.threads)?window.TSADemo.threads:[];}
  function hasBundledDemoThread(){if(!ui.demo||!ui.thread||!ui.row)return false;const id=ui.row.conversationKey||ui.row.id;const record=bundledDemoRecords().find(item=>item.id===id&&item.collection===ui.row.collection);if(!record||ui.thread.id!==id||ui.thread.collection!==record.collection)return false;const ref=typeof window.TSADemo.reference==='function'?window.TSADemo.reference(id):null;return !ref||identity(ref)===identity(ui.row);}
  function prepareDemoLibrary(){ui.view='library';ui.collection='all';ui.q='';ui.mode='exact';ui.role='';ui.sort='updated';$('collection-select').value='all';$('search-input').value='';$('role-select').value='';$('sort-select').value='updated';resetPaging();toggleFilters(false);updateView();}
  async function openDemoConversation(id){
    if(!ui.demo||!bundledDemoRecords().some(item=>item.id===id)){toast('This conversation is not part of the built-in demo.');return;}
    const epoch=ui.connectToken;
    const row=typeof window.TSADemo.reference==='function'?window.TSADemo.reference(id):(await demoAdapter.request('browse',{collection:'all',sort:'updated',limit:500,offset:0})).items.find(item=>(item.conversationKey||item.id)===id);
    if(!row||!ui.demo||epoch!==ui.connectToken)return;
    prepareDemoLibrary();await loadList();
    if(!ui.demo||epoch!==ui.connectToken)return;
    await openThread(row,{fromStart:true});
  }
  async function openDemoGuideLink(parsed){
    // This reserved origin never reaches the browser/shell, including malformed links.
    if(!hasBundledDemoThread()){toast('Guide shortcuts are available only inside the built-in demo.');return;}
    const epoch=ui.connectToken;
    const match=/^\/(chat|action)\/([a-z0-9-]+)$/.exec(parsed.pathname);
    if(parsed.protocol!=='https:'||parsed.hostname!=='guide.threadshelf.invalid'||parsed.username||parsed.password||parsed.port||parsed.hash||!match){toast('This guide shortcut is not supported.');return;}
    const [,kind,target]=match;
    const queryKeys=[...parsed.searchParams.keys()];
    if(kind==='chat'){
      if(queryKeys.length){toast('This guide shortcut is not supported.');return;}
      await openDemoConversation(target);return;
    }
    const allowed=new Set(['connect','settings','library','pins','recent','focus','outline','search']);
    if(!allowed.has(target)||(target!=='search'&&queryKeys.length)||(target==='search'&&(queryKeys.length>1||queryKeys.some(key=>key!=='q')))){toast('This guide shortcut is not supported.');return;}
    if(target==='connect'){showConnection();return;}
    if(target==='settings'){showDialog('settings-dialog');return;}
    if(target==='focus'){setFocus(true);return;}
    if(target==='outline'){toggleOutline(true);return;}
    if(target==='pins'||target==='recent'){prepareDemoLibrary();setView(target);return;}
    const query=target==='search'?(parsed.searchParams.get('q')||''):'';
    if(query.length>4000){toast('This guide search is too long.');return;}
    prepareDemoLibrary();ui.q=query.trim();$('search-input').value=ui.q;
    await loadList();if(!ui.demo||epoch!==ui.connectToken)return;if(ui.focus)setFocus(false);$('app').classList.remove('shelf-hidden');
    if(target==='search'){$('search-input').focus();$('search-input').select();}
  }
  async function openExternal(url){try{const parsed=new URL(url);if(parsed.hostname.replace(/\.$/,'')==='guide.threadshelf.invalid'){await openDemoGuideLink(parsed);return;}if(!['http:','https:','mailto:'].includes(parsed.protocol))throw new Error('This link type is not supported.');if(desktop)await bridge.openExternal(url);else window.open(url,'_blank','noopener,noreferrer');}catch(error){toast(errorMessage(error));}}
  function threadMarkdown(){const messages=ui.thread?window.TSAContent.normalize(ui.thread):[];const title=ui.thread&&ui.thread.title||ui.row&&ui.row.title||'Conversation';return `# ${title}\n\n`+messages.map(message=>{const role=message.sourceRole ?? message.role;return `## ${role==='user'?'You':role==='assistant'?'Assistant':role.charAt(0).toUpperCase()+role.slice(1)}${message.model?' · '+message.model:''}\n\n${typeof message.content==='string'?message.content:JSON.stringify(message.content,null,2)}\n`;}).join('\n---\n\n');}
  async function exportThread(){if(!ui.thread)return;const name=(ui.thread.title||ui.row.title||'conversation').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-').trim().slice(0,120)+'.md';const text=threadMarkdown();try{if(desktop){const result=await bridge.exportFile({name,text});if(result&&result.canceled)return;if(result===false)return;}else{const blob=new Blob([text],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}toast('Markdown export prepared.');}catch(error){toast('Could not export: '+errorMessage(error));}}
  function saveSearch(){if(!ui.q.trim()){toast('Run a search first, then save it here.');$('search-input').focus();return;}if(state.savedSearches.some(item=>owned(item)&&item.collection===ui.collection&&item.q===ui.q&&item.mode===ui.mode&&item.role===ui.role)){toast('This search is already saved.');return;}if(state.savedSearches.length>=100){toast('Your 100-search limit is reached. Remove a saved search to add another.');return;}state.savedSearches.push({serverUrl:scope(),collection:ui.collection,q:ui.q,mode:ui.mode,role:ui.role,sort:ui.sort,savedAt:Date.now()});save();toast('Search saved for this server.');}
  function renderSaved(){const searches=state.savedSearches.map((item,index)=>({...item,index})).filter(owned);$('saved-list').innerHTML=searches.length?searches.map(item=>`<div class="saved-entry"><button data-saved="${item.index}"><strong>${esc(item.q)}</strong><small>${esc(item.collection)} · ${item.mode==='semantic'?'Semantic':'Text search'}${item.role?' · '+esc(item.role):''}</small></button><button class="icon-button" data-remove-search="${item.index}" title="Delete saved search" aria-label="Delete saved search ${esc(item.q)}">${icon('trash')}</button></div>`).join(''):'<div class="results-empty"><strong>No saved searches yet.</strong>Run a search, then use the + button to keep it for another visit.</div>';}
  function setView(view){toggleFilters(false);ui.view=view;resetPaging();updateView();$('app').classList.remove('shelf-hidden');if(ui.focus)setFocus(false);loadList();}
  function setFocus(enabled){ui.focus=enabled;$('app').classList.toggle('focus-mode',enabled);$('focus-mode').setAttribute('aria-label',enabled?'Exit focus mode':'Enter focus mode');$('focus-mode').title=enabled?'Exit focus mode (Esc)':'Focus mode (Ctrl+Shift+F)';if(enabled){toggleOutline(false);toggleFilters(false);}}
  function submitSearch(){ui.q=$('search-input').value.trim();resetPaging();loadList();}
  async function importViewerIcons() {
    const button=$('import-viewer-icons'), status=$('icon-import-status');
    button.disabled=true;
    try {
      const result=await bridge.importIconCatalogue();
      if(result.cancelled){status.textContent='Import cancelled.';return;}
      window.TSARich.Icons.installLocalIconCatalogue(result.rows);
      status.textContent='Full viewer icon catalogue available.';
      if(ui.thread)renderThread();
    } catch(error) {
      status.textContent=errorMessage(error);
    } finally {button.disabled=false;}
  }
  function bindEvents(){
    if(desktop && typeof bridge.importIconCatalogue==='function'){
      $('icon-import-settings').hidden=false;
      $('import-viewer-icons').addEventListener('click',importViewerIcons);
    }
    $('toggle-filters').addEventListener('click',()=>toggleFilters());
    $('connection-button').addEventListener('click',showConnection);$('welcome-connect').addEventListener('click',showConnection);$('welcome-demo').addEventListener('click',startDemo);$('connect-demo').addEventListener('click',startDemo);$('leave-demo').addEventListener('click',()=>{showConnection();if(!desktop){$('connect-error').textContent='This offline demo includes built-in guides and sample conversations. The desktop application connects to your ThreadShelf server.';$('connect-error').hidden=false;}});
    $('connect-form').addEventListener('submit',event=>{event.preventDefault();connect($('server-url').value.trim());});
    document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}}));
    document.querySelectorAll('[data-view]').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
    $('home-button').addEventListener('click',()=>{if(ui.demo&&bundledDemoRecords().some(item=>item.id==='guide-start-here')){openDemoConversation('guide-start-here');return;}clearThread();if(ui.focus)setFocus(false);});
    $('search-form').addEventListener('submit',event=>{event.preventDefault();submitSearch();});$('search-input').addEventListener('search',()=>{if(!$('search-input').value)submitSearch();});$('reset-search').addEventListener('click',()=>{$('search-input').value='';submitSearch();});
    document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{ui.mode=button.dataset.mode;updateView();if(ui.q){resetPaging();loadList();}}));
    $('collection-select').addEventListener('change',()=>{rememberPosition();ui.collection=$('collection-select').value;if(!ui.demo){state.collection=ui.collection;save();}clearThread();resetPaging();loadList();});$('role-select').addEventListener('change',()=>{ui.role=$('role-select').value;resetPaging();loadList();});$('sort-select').addEventListener('change',()=>{ui.sort=$('sort-select').value;resetPaging();loadList();});
    $('results-list').addEventListener('click',event=>{const card=event.target.closest('[data-result]');if(card){const row=ui.items[Number(card.dataset.result)];if(row)openThread(row);}if(event.target.closest('[data-retry]'))loadList();});
    $('previous-page').addEventListener('click',()=>{if(ui.offsets.length){ui.offset=ui.offsets.pop();loadList();$('results-list').scrollTop=0;}});$('next-page').addEventListener('click',()=>{if(ui.hasMore){ui.offsets.push(ui.offset);ui.offset=ui.nextOffset;loadList();$('results-list').scrollTop=0;}});
    $('toggle-library').addEventListener('click',()=>{if(ui.focus)setFocus(false);$('app').classList.toggle('shelf-hidden');});$('hide-library').addEventListener('click',()=>$('app').classList.add('shelf-hidden'));$('focus-mode').addEventListener('click',()=>setFocus(!ui.focus));
    $('pin-thread').addEventListener('click',togglePin);$('copy-thread').addEventListener('click',()=>{if(ui.thread)copyText(window.TSAContent.plainText(ui.thread));});$('export-thread').addEventListener('click',exportThread);$('toggle-outline').addEventListener('click',()=>toggleOutline());$('close-outline').addEventListener('click',()=>toggleOutline(false));$('outline-list').addEventListener('click',event=>{const button=event.target.closest('[data-target]');if(button){const target=document.getElementById(button.dataset.target);if(target)target.scrollIntoView({block:'start'});if(matchMedia('(max-width:1180px)').matches)toggleOutline(false);}});$('back-top').addEventListener('click',()=>$('reader-scroll').scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}));
    for(const type of ['wheel','touchstart','pointerdown','keydown'])$('reader-scroll').addEventListener(type,()=>{ui.keepSavedPosition=false;},{passive:true});
    $('reader-scroll').addEventListener('scroll',()=>{updateProgress();clearTimeout(positionTimer);positionTimer=setTimeout(rememberPosition,350);},{passive:true});
    $('find-thread').addEventListener('click',showFind);$('find-close').addEventListener('click',closeFind);$('find-input').addEventListener('input',()=>{clearTimeout(findTimer);findTimer=setTimeout(runFind,120);});$('find-input').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();selectFind(ui.findIndex+(event.shiftKey?-1:1));}if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeFind();}});$('find-prev').addEventListener('click',()=>selectFind(ui.findIndex-1));$('find-next').addEventListener('click',()=>selectFind(ui.findIndex+1));
    $('settings-button').addEventListener('click',()=>showDialog('settings-dialog'));$('reading-settings').addEventListener('click',()=>showDialog('settings-dialog'));document.querySelectorAll('#theme-choices [data-theme]').forEach(button=>button.addEventListener('click',()=>{state.theme=button.dataset.theme;applyAppearance();save();}));$('font-size').addEventListener('input',()=>{state.fontSize=Number($('font-size').value);applyAppearance();save();updateProgress();});$('line-width').addEventListener('change',()=>{state.lineWidth=$('line-width').value;applyAppearance();save();updateProgress();});$('image-mode').addEventListener('change',()=>{state.imageMode=$('image-mode').value==='auto'?'auto':'click';save();if(ui.cleanup?.configureImages)ui.cleanup.configureImages({imageMode:state.imageMode});else if(ui.thread)renderThread();updateProgress();});$('html-preview-external').addEventListener('change',async()=>{state.htmlPreviewExternal=$('html-preview-external').checked;if(ui.thread)renderThread();await persist();});$('show-reasoning').addEventListener('change',()=>{state.showReasoning=$('show-reasoning').checked;save();if(ui.thread)renderThread();});
    $('hide-intermediate-json').addEventListener('change',async()=>{clearTimeout(positionTimer);ui.keepSavedPosition=true;state.hideIntermediateJson=$('hide-intermediate-json').checked;if(ui.thread)renderThread();if(ui.pageToken===ui.listToken)applyListVisibility();await persist();});
    for(const [id,key] of [['code-wrap','codeWrap'],['code-line-numbers','codeLineNumbers']])$(id).addEventListener('change',async()=>{state[key]=$(id).checked;if(ui.thread)renderThread();await persist();});
    $('save-search-button').addEventListener('click',saveSearch);$('saved-searches-button').addEventListener('click',()=>{renderSaved();showDialog('saved-dialog');});$('saved-list').addEventListener('click',event=>{const remove=event.target.closest('[data-remove-search]');if(remove){state.savedSearches.splice(Number(remove.dataset.removeSearch),1);save();renderSaved();return;}const button=event.target.closest('[data-saved]');if(!button)return;const item=state.savedSearches[Number(button.dataset.saved)];if(!item)return;if(!ui.collections.some(c=>c.name===item.collection)){toast('This collection is no longer available on the connected server.');return;}ui.collection=item.collection;$('collection-select').value=item.collection;ui.q=item.q;ui.mode=item.mode;ui.role=item.role||'';ui.sort=item.sort||'updated';$('search-input').value=ui.q;$('role-select').value=ui.role;$('sort-select').value=ui.sort;$('saved-dialog').close();setView('library');});
    document.addEventListener('keydown',event=>{if(event.defaultPrevented)return;const command=event.ctrlKey||event.metaKey;const dialogOpen=document.querySelector('dialog[open]');if(dialogOpen)return;if(command&&event.key.toLowerCase()==='k'){event.preventDefault();if(ui.focus)setFocus(false);$('app').classList.remove('shelf-hidden');$('search-input').focus();$('search-input').select();}else if(command&&event.shiftKey&&event.key.toLowerCase()==='f'){event.preventDefault();setFocus(!ui.focus);}else if(command&&event.key.toLowerCase()==='f'){event.preventDefault();showFind();}else if(command&&event.key==='\\'){event.preventDefault();$('toggle-library').click();}else if(event.key==='Escape'){if(!$('filter-panel').hidden){toggleFilters(false);$('toggle-filters').focus();}else if(!$('find-bar').hidden)closeFind();else if(!$('outline-pane').hidden)toggleOutline(false);else if(ui.focus)setFocus(false);else if(matchMedia('(max-width:760px)').matches)$('app').classList.add('shelf-hidden');}});
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(state.theme==='system')applyAppearance();});window.addEventListener('resize',updateProgress);window.addEventListener('pagehide',()=>{rememberPosition();persist();});window.addEventListener('beforeunload',()=>{rememberPosition();persist();});
  }
  async function init(){
    if(!window.TSABoot)throw new Error('The startup module could not be loaded. Please retry startup.');
    try{const loaded=desktop?await bridge.loadState():JSON.parse(localStorage.getItem(browserStorageKey)||'null');if(loaded&&typeof loaded==='object')state={...defaults,...loaded};stateWritable=true;}catch(error){stateWritable=false;const startupTheme=document.documentElement.dataset.startupTheme;if(startupTheme==='light'||startupTheme==='dark')state.theme=startupTheme;const warning='Saved preferences could not be loaded. Changes stay in this session. '+(desktop?'Close Alternative and restore a backup or move aside its profile before restarting.':'Preserve or repair this browser’s saved demo preferences before reloading.');$('settings-warning').textContent=warning;$('settings-warning').hidden=false;$('settings-save-status').textContent='Changes apply to this session only.';toast('Saved preferences are protected. Changes stay in this session; see Settings for recovery.');}
    state.pins=Array.isArray(state.pins)?state.pins:[];state.savedSearches=Array.isArray(state.savedSearches)?state.savedSearches:[];state.recent=Array.isArray(state.recent)?state.recent:[];state.positions=state.positions&&typeof state.positions==='object'?state.positions:{};state.theme=['system','light','dark'].includes(state.theme)?state.theme:'system';state.fontSize=Math.max(14,Math.min(24,Number(state.fontSize)||16));state.lineWidth=['compact','comfortable','wide'].includes(state.lineWidth)?state.lineWidth:'comfortable';
    state.imageMode=state.imageMode==='auto'?'auto':'click';
    state.htmlPreviewExternal=state.htmlPreviewExternal!==false;
    state.hideIntermediateJson=state.hideIntermediateJson===true;state.codeWrap=state.codeWrap===true;state.codeLineNumbers=state.codeLineNumbers===true;
    if(desktop && typeof bridge.readIconCatalogue==='function'){
      try{window.TSARich.Icons.installLocalIconCatalogue(await bridge.readIconCatalogue());}
      catch(error){$('icon-import-status').textContent=errorMessage(error);}
    }
    stateInitialized=true;
    applyAppearance();bindEvents();updateConnection();updateView();
    await window.TSATTS?.init({icon,toast,openSettings:()=>showDialog('settings-dialog'),getSourceId:()=>ui.row?scopedKey(ui.row):''});
    if(matchMedia('(max-width:760px)').matches)$('app').classList.add('shelf-hidden');
    if(!desktop){await startDemo();await window.TSABoot.ready();return;}
    // The local workspace is usable before an optional server reconnect finishes.
    await loadList();
    if(!await window.TSABoot.ready())return;
    if(state.collection){
      const token=++ui.connectToken;
      $('connection-label').textContent='Reconnecting to ThreadShelf';$('connection-detail').textContent=state.serverUrl;
      try{const response=await bridge.connect(state.serverUrl);if(token!==ui.connectToken)return;ui.connected=true;setCollections(response);updateConnection();await loadList();}
      catch(error){if(token!==ui.connectToken)return;$('connection-label').textContent='Connect your server';$('connection-detail').textContent='Server unavailable · click to reconnect';$('results-notice').textContent=errorMessage(error);$('results-notice').hidden=false;}
    }
  }
  window.TSAFlush=async()=>{await window.TSATTS?.flush().catch(()=>{});if(!stateInitialized||!stateWritable)return false;rememberPosition();return persist();};
  init().catch(error=>{console.error(error);if(window.TSABoot)window.TSABoot.fail(error);else{document.documentElement.dataset.boot='error';$('app').inert=true;$('app').dataset.ready='error';$('startup-status').textContent='The workspace could not start';$('startup-detail').textContent=errorMessage(error);$('startup-screen').setAttribute('aria-busy','false');}});
})();

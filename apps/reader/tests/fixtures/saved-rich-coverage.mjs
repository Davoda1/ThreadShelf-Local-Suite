// Saved-archive inputs synthesized for qualification. No private conversation data is used.
import {readFileSync} from 'node:fs';
import {readerMessage,genuiMessage} from './chart-compatibility.mjs';

export const icons = 'arrow-right arrow-down trending-up trending-down swords arrow-down-up check-circle check-circle-2 check-circle-filled refresh-cw alert-circle alert-triangle copy hard-drive file-archive folder-search rotate-ccw minus plus download file-text file-code server database sparkles archive badge-check file-search layout-dashboard panels-top-left type'.split(' ');
export const components = 'card spacer box row text title caption badge slider divider icon grid grid-item table table-row table-cell list list-item label Entity AsyncImage AsyncImageGroup Chart Cite Link svg'.split(' ');
export const widgetLabels = {
  async_image_group:'Archived image request',i:'Archived images',image_group:'Archived images',image:'Archived image',images:'Archived images',
  navlist:'Archived source list',entity:'Archived entity',video:'Archived video',audio:'Archived audio',
  forecast:'Archived weather',weather:'Archived weather',finance:'Archived market data',schedule:'Archived schedule',
  standings:'Archived standings',sports:'Archived sports data',product_entity:'Archived product',product_query:'Archived products',
  businesses_map:'Archived locations',map_widget:'Archived locations',visualization:'Archived visualization',visualize:'Archived visualization',chart:'Archived chart',
  charts_widget_v2:'Archived chart',suggest_automation:'Archived suggestion',
};
export const grokLabels = {
  citation_card:'Source',citation_card_list:'Sources',image_card:'Image',images_card:'Images',
  generated_image_card:'Generated image',generated_video_card:'Video',generated_audio_card:'Audio',
  media_variant_card:'Media variant',rendered_file_card:'File',chart_card:'Chart',visualization_card:'Visualization',
  places_card:'Places',weather_card:'Weather',sports_card:'Sports',finance_card:'Market data',x_posts_card:'X posts',
  x_users_card:'X profiles',mcp_app_card:'Archived app',ui_card:'Archived interface',ask_user_question_card:'Archived question',
  request_permission_card:'Archived permission request',request_connector_auth_card:'Archived connection request',
  location_request_card:'Archived location request',checkout_form_card:'Archived checkout form',automation_card:'Archived task',
  safety_warning:'Saved warning',artifact:'Artifact',tool_usage_card:'Archived tool activity',
};
export const operations = {render_inline_citation:'citation_card',render_searched_image:'image_card',render_generated_image:'generated_image_card',
  render_edited_image:'generated_image_card',render_file:'rendered_file_card',render_chart:'chart_card',
  render_visualization:'visualization_card',render_ui:'ui_card',ui:'ui_card'};
export const grokTags = 'grok:render grok:richcontent grok grok-card grok-card-list grok-generated-images grok-file-card-group xaiArtifact xai:tool_usage_card image-card file-mention'.split(' ');
// The official Lucide definitions for these five names consist entirely of basic shapes.
const lucidePrimitiveIcons = {
  'trending-down': ['polyline','polyline'],
  swords: ['polyline','line','line','line','polyline','line','line','line'],
  server: ['rect','rect','line','line'],
  'layout-dashboard': ['rect','rect','rect','rect'],
  type: ['polyline','line','line'],
};
export const cases=[];
const fence = String.fromCharCode(96).repeat(3);
const marker=(family,...parts)=>''+[family,...parts].join('')+'';
const labels=['Loft inventory','川沿いの温室'];
const urls=['https://loft.example.invalid/morning','https://garden.example.invalid/notes'];
const ids=['turn0search4','turn7view9'];
const context={references:Object.fromEntries(ids.map((id,i)=>[id,{title:labels[i],url:urls[i]}]))};
const checks=(selector,n=1)=>({selector,n});
const exact=(selector,values)=>({selector,values});
const attr=(selector,key,values)=>({selector,key,values});
function put(group,type,i,source,expect,metadata={}) {
  cases.push({id:[group,type,i+1].join('/'),group,type,i,source,expect,metadata});
}
for(const [i,title] of labels.entries()){
  const id=ids[i],url=urls[i];
  for(const name of icons){
    const component='<icon name="'+name+'" size="'+(i?'md':'sm')+'" color="'+(i?'secondary':'success')+'"/>';
    const source=i?'<row><text>'+title+'</text>'+component+'</row>':'| Item | Icon |\n|---|---|\n| '+title+' | '+component+' |';
    const selector=(i?'.rich-row':'td')+' [data-rich-icon="'+name+'"]';
    const primitives = lucidePrimitiveIcons[name];
    const svg = selector+' svg[data-icon-route="lucide:'+name+'"]';
    const geometry = primitives ? [
      checks(svg), checks(svg+' > *',primitives.length),
      ...primitives.map((tag,index)=>checks(svg+' > '+tag+':nth-child('+(index+1)+')')),
    ] : [checks(selector+' svg path',-1)];
    put('icon',name,i,source,[checks(selector),...geometry,checks(selector+' .rich-icon-fallback',0)]);
  }
  const count=i?3:1;
  const items=Array.from({length:count},(_,j)=>title+' '+(j+1));
  const grid='<grid columns={'+(i?3:1)+'}>'+items.map(s=>'<grid-item><badge>'+s+'</badge></grid-item>').join('')+'</grid>';
  const list='<list marker="number" connector="solid">'+items.map(s=>'<list-item><text>'+s+'</text></list-item>').join('')+'</list>';
  const section='<box><row><title>'+title+'</title><spacer/><caption>Edition '+(i?4:2)+'</caption></row><divider/></box>';
  const source='<card>'+(i?[list,grid,section]:[section,grid,list]).join('\n')+'</card>';
  put('component','layout',i,source,[...['card','box','row','spacer','divider','grid','list'].map(t=>checks('.rich-'+t)),exact('.rich-title',[title]),exact('.rich-caption',['Edition '+(i?4:2)]),exact('.rich-grid-item .rich-badge',items),exact('.rich-list-item .rich-text',items)]);
  const table='<table><table-row><table-cell colSpan={2}>'+title+'</table-cell></table-row><table-row><table-cell align="center">'+count+'</table-cell><table-cell>Detail</table-cell></table-row></table>';
  put('component','custom-table',i,table,[attr('.rich-table th','colspan',['2']),exact('.rich-table td',[String(count),'Detail'])]);
  put('component','references',i,'Read <Entity value="'+title+'"/>. <Cite ref="'+id+'"/> <Link url="'+url+'">'+title+'</Link>.',
    [exact('.rich-entity',[title]),attr('a.rich-citation-link','href',[url]),attr('a.rich-link','href',[url])],context);
  const image='<AsyncImage query="'+title+'"/>';
  put('component','images',i,image+'\n\n<AsyncImageGroup query={'+JSON.stringify(items)+'}/>',
    [attr('.rich-image-placeholder','data-rich-image-query',[title]),checks('.rich-image-group-slot'),exact('.rich-image-group-queries li',items)]);
  const n=i?'length':'cups',set=i?'setLength':'setCups',initial=i?3:1;
  const slider='{@body const ['+n+','+set+'] = DIL.useState('+initial+')}\n<box><row><label>'+title+'</label><text>{'+n+'.toFixed(1)}</text></row><slider min={0} max={'+(i?8:4)+'} step={'+(i?'0.25':'0.5')+'} value={'+n+'} onChange={'+set+'}/></box>';
  put('component','local-slider',i,slider,[checks('.rich-local-widget'),exact('.rich-label',[title]),attr('input.rich-local-slider','aria-label',[title]),attr('input.rich-local-slider','max',[String(i?8:4)])]);
  const end=i?18:9;
  const svg='<svg viewBox="0 0 24 24"><path d="M0 0L'+end+' 8"/><circle cx="10" cy="10" r="'+(i?4:2)+'"/><rect width="4" height="3"/><line x1="1" x2="'+end+'" y1="4" y2="7"/><text x="3" y="9">'+title+'</text></svg>';
  put('component','svg',i,svg,[attr('svg[viewBox="0 0 24 24"] path','d',['M0 0L'+end+' 8']),attr('svg[viewBox="0 0 24 24"] circle','r',[String(i?4:2)]),checks('svg[viewBox="0 0 24 24"] rect'),attr('svg[viewBox="0 0 24 24"] line','x2',[String(end)]),exact('svg[viewBox="0 0 24 24"] text',[title])]);
  for(const [family,label] of Object.entries(widgetLabels)){
    let src,expect=[exact('.rich-passive-label',[label])];
    if(family==='navlist'){
      const refs=i?[ids[1],ids[0],'turn5search2']:[id];
      const references={...context.references,turn5search2:{title:'Third route',url:'https://third.example.invalid/turns'}};
      src=marker(family,title,...refs.map(r=>r+';'+references[r].title));
      expect.push(attr('li a','href',refs.map(r=>references[r].url)));
      put('archived-widget',family,i,src,expect,{references});continue;
    }
    if(['i','image','images','image_group'].includes(family)){
      src=marker(family,...(i?[ids[1],'turn8image3',ids[0]]:[ids[0]]));
      expect.push(attr('.rich-archived-widget a','href',i?[urls[1],urls[0]]:[urls[0]]),checks('.rich-citation-unresolved',i?1:0));
    }else{
      const data=i?{name:title,text:'Night inventory',items:['mint','sage','thyme']}:{title,description:'Weekday opening',value:14};
      src=family==='entity'?genuiMessage({entity:data}):marker(family,JSON.stringify(data));
      expect.push(exact('.rich-archive-source pre',[src]),checks('[data-archive-family="'+family+'"]'));
    }
    put('archived-widget',family,i,src,expect,context);
  }
  put('chatgpt','cite',i,marker('cite',...(i?[ids[1],ids[0]]:[ids[0]])),[attr('.rich-native-citation a','href',i?[urls[1],urls[0]]:[urls[0]])],context);
  for(const family of ['citation','refs'])put('genui',family,i,genuiMessage({[family]:i?{refs:[ids[1],ids[0]]}:id}),[attr('a.rich-citation-link','href',i?[urls[1],urls[0]]:[urls[0]])],context);
  put('genui','suggest_automation',i,genuiMessage({suggest_automation:{label:title}}),[checks('.rich-passive'),{selector:'.rich-passive',includes:title},checks('.rich-passive button',0)]);
  put('genui','map_widget',i,genuiMessage({map_widget:{points:items.map((name,j)=>({name,category:'Sector '+j}))}}),[exact('.rich-passive li',items.map((name,j)=>name+' — Sector '+j))]);
  const file=i?'turn4file5':'turn3file1',filename=i?'産地.tar.xz':'résumé.pdf',lines=i?'L51-L55':'L7';
  put('chatgpt','filecite',i,marker('filecite',file,lines),[exact('.rich-file-reference',[filename+' ('+lines+')']),attr('.rich-file-reference','href',[url])],{references:{[file]:{url,filename}}});
  put('chatgpt','entity',i,marker('entity',JSON.stringify(i?['place',title,'East garden']:['project',title])),[exact('.rich-entity',[title])]);
  const code=i?'node sample.mjs --version':'SELECT sku FROM supplies;';
  put('wrapper','code',i,'<CodeBlock'+(i?'':' language="sql"')+'>'+code+'</CodeBlock>',[exact('pre code',[code])]);
  put('wrapper','document',i,'<WritingBlock '+(i?'variant="document"':'id="12" variant="document"')+'># '+title+'\n\n'+(i?'1. Mint\n2. Sage':'**Cabinet**')+'</WritingBlock>',
    [exact('.rich-writing-document h1',[title]),i?exact('.rich-writing-document li',['Mint','Sage']):exact('.rich-writing-document strong',['Cabinet'])]);
  put('wrapper','status',i,'::browser-complete{title='+(i?"'"+title+"'":'"'+title+'"')+'}',[{selector:'.rich-browser-status',includes:title}]);
  put('wrapper','memory',i,title+(i?' recalled <MemoryCite/> twice <MemoryCite />':' notes <MemoryCite />'),[checks('.rich-citation-unresolved',i?2:1)]);
  put('wrapper','codex-file',i,':codex-file-citation{path="sandbox:/artifacts/'+filename+'" purpose="output"}',[{selector:'.ts-file-citation',includes:filename}]);
  const pageId=i?'page_greenhouse':'page_storage',pageUrl='https://chatgpt.com/space/'+pageId;
  put('wrapper','page',i,'::page-preview{page_id="'+pageId+'"}',[attr('a.rich-page-preview','href',[pageUrl]),{selector:'.rich-page-preview',includes:title}],{pages:{[pageId]:{url:pageUrl,title,titleSource:'saved-link'}}});
  const refs=i?['12','2','12']:['0','1'];
  put('wrapper','venice',i,refs.map((r,j)=>title+j+'^'+r+'^').join(' '),[exact('.venice-citation',refs)]);
}


for(const [i,title] of labels.entries()){
  const categories=i?['Mint','Thyme','Mint']:['Cabinet','Loft'];
  for(const kind of ['vertical-bar','horizontal-bar','line','area','pie','doughnut','scatter']){
    const type=kind.endsWith('bar')?'bar':kind,horizontal=kind==='horizontal-bar',scatter=type==='scatter',circle=['pie','doughnut'].includes(type);
    const values=circle?(i?[8,0,3]:[3,7]):(i?[0,1.125,5]:[-2.5,4]);
    const xs=i?[-1.5,2,6]:[0.5,4];
    const points=values.map((y,j)=>({x:xs[j],y}));
    const saved={chartType:type,meta:{title},series:[{dataKey:'value',label:title}],data:categories.map((label,j)=>({label:scatter?xs[j]:label,value:values[j]}))};
    if(circle){saved.nameKey='label';saved.valueKey='value';}else saved.xKey='label';
    if(horizontal)saved.layout='vertical';
    const schema={schema:'threadshelf-chart',version:1,type,title,series:scatter?[{label:title,points}]:[{label:title,values}]};
    if(!scatter)schema.categories=categories;
    if(horizontal)schema.orientation='horizontal';
    const js={type,data:{datasets:[{label:title,data:scatter?points:values}]},options:{plugins:{title:{display:true,text:title}}}};
    if(!scatter)js.data.labels=categories;
    if(horizontal)js.options.indexAxis='y';
    const rows=scatter?points.map(p=>[title,String(p.x),String(p.y),'']):categories.map((label,j)=>[label,String(values[j])]);
    if(!i&&!circle){
      const extra=[1.5,-3.125],extraLabel='Reference shelf';
      saved.series.push({dataKey:'baseline',label:extraLabel});
      saved.data.forEach((r,j)=>{r.baseline=extra[j];});
      const extraPoints=extra.map((y,j)=>({x:xs[j],y}));
      schema.series.push(scatter?{label:extraLabel,points:extraPoints}:{label:extraLabel,values:extra});
      js.data.datasets.push({label:extraLabel,data:scatter?extraPoints:extra});
      if(scatter)rows.push(...extraPoints.map(p=>[extraLabel,String(p.x),String(p.y),'']));
      else rows.forEach((r,j)=>r.push(String(extra[j])));
    }
    const figure='.rich-chart[data-chart-type="'+type+'"]';
    const expect=[checks(figure),exact(figure+' figcaption',[title]),checks(figure+' .rich-chart-viewport svg'),{selector:figure+' tbody tr',rows},{selector:figure+' .rich-chart-viewport',chart:kind}];
    for(const [format,data] of [['saved',saved],['schema-v1',schema]]){
      for(const route of ['Chart','chart','charts_widget_v2']){
        const src=route==='Chart'?readerMessage(data):genuiMessage({[route]:{content:data,...(route==='charts_widget_v2'?{language:'recharts-json'}:{})}});
        put('chart',format+'-'+route+'-'+kind,i,src,expect);
      }
    }
    for(const [format,data] of [['chartjs',js],['schema-v1',schema]]){
      // The Grok Chart.js adapter supports explicit area only through threadshelf-chart v1.
      const works=type!=='area'||format==='schema-v1';
      const id='series-'+i, record={cardType:'chart_card',config:data},metadata={grokCards:{[id]:record}};
      const src='<grok:render card_type="chart_card" card_id="'+id+'"/>';
      const code=fence+'chartjs\n'+JSON.stringify(data,null,i?2:0)+'\n'+fence;
      const fallback=[checks('.rich-chart',0),{selector:'.grok-status',includes:'saved data'},checks('.grok-source',-1)];
      put('chart',format+'-grok-card-'+kind,i,src,works?expect:fallback,metadata);
      put('chart',format+'-grok-fence-'+kind,i,code,works?expect:fallback);
    }
  }
}
function dataFor(family,i){
  const title=labels[i],url=urls[i],record={cardType:family,title};
  if(['image_card','generated_image_card'].includes(family))return {...record,caption:title,...(i?{}:{url})};
  if(['generated_video_card','generated_audio_card','rendered_file_card','media_variant_card'].includes(family))return {...record,file_name:i?'温室-notes.ogg':'Cabinet plan.pdf',...(i?{}:{url})};
  if(family==='citation_card')return {...record,url};
  if(family==='chart_card')return {...record,config:{type:'line',data:{labels:i?['Mint','Dill','Rosemary']:['Door','Shelf'],datasets:[{label:title,data:i?[3,0,7]:[-1.5,3]}]}}};
  return i?{...record,summary:'Field review',locations:[{name:'河岸'},{name:'Courtyard'}],revision:7}:{...record,note:'Weekday plan',count:3};
}
function grokSetup(family,i){
  const id=i?'field-28':'loft-39',url=urls[i],title=labels[i];
  const multiple=family==='citation_card_list'||family==='images_card';
  const ids=multiple&&i?[id,'north-8','north-3']:[id];
  const data=multiple?Object.fromEntries(ids.map((id,j)=>[id,{...dataFor(family==='images_card'?'image_card':'citation_card',i),title:title+j,url:url+'/'+j,caption:title+j}])):{[id]:dataFor(family,i)};
  let expect=[];
  if(family==='citation_card_list'||family==='citation_card')expect=[attr('.grok-citation a','href',multiple?ids.map((_,j)=>url+'/'+j):[url])];
  else{
    const node='.grok-card[data-grok-family="'+family+'"]';
    expect=[checks(node),exact(node+' > .grok-card-header strong',[grokLabels[family]])];
    if(family==='images_card')expect.push(exact(node+' .grok-caption',ids.map((_,j)=>title+j)),checks(node+' .reader-markdown-image',ids.length));
    else if(['image_card','generated_image_card'].includes(family)){
      expect.push(exact('.grok-caption',[title]),checks('.reader-markdown-image',i?0:1));
      if(i)expect.push({selector:'.grok-status',includes:'unavailable'});
    }else if(['generated_audio_card','generated_video_card','media_variant_card','rendered_file_card'].includes(family)){
      expect.push(i?{selector:'.grok-status',includes:'温室-notes.ogg'}:attr('a.grok-link','href',[url]));
    }else if(family==='chart_card')expect.push(checks('.rich-chart[data-chart-type="line"] tbody tr',i?3:2));
    else if(family==='tool_usage_card')expect.push({selector:'.grok-status',includes:'tool activity'});
    else if(family!=='artifact')expect.push({selector:node+' > .grok-fields',includes:title});
    if(family!=='images_card')expect.push({selector:node+' > .grok-identity',includes:id});
  }
  return {ids,expect,metadata:{grokCards:data}};
}
for(const i of [0,1]){
  const title=labels[i];
  for(const family of Object.keys(grokLabels)){
    const {ids,expect,metadata}=grokSetup(family,i);
    let src=i?'<grok-card data-type="'+family+'" data-id="'+ids.join('%2C')+'"></grok-card>':'<grok:render card_type="'+family+'" card_id="'+ids.join(',')+'"/>';
    if(family==='images_card')src='<grok-generated-images data-id="'+ids.join('%2C')+'"></grok-generated-images>';
    put('grok-family',family,i,src,expect,metadata);
  }
  for(const [op,family] of Object.entries(operations)){
    const {ids,expect,metadata}=grokSetup(family,i);
    const src=i?'<grok-card data-plain-type="'+op+'" data-id="'+ids[0]+'" data-arg-section="Herbs%20and%20seeds"></grok-card>':'<grok:render type="'+op+'" card_id="'+ids[0]+'"><argument name="section">Storage</argument></grok:render>';
    put('grok-operation',op,i,src,expect,metadata);
  }
  for(const tag of grokTags){
    const id=i?'dispatch-2':'loft-8',url=urls[i];let src,expect,metadata={};
    if(tag==='xaiArtifact'){
      src='<xaiArtifact title="'+title+'" contentType="text/markdown"># '+title+'\n\n'+(i?'1. Mint\n2. Sage':'**Shelf**')+'</xaiArtifact>';
      expect=[exact('.grok-card h1',[title]),i?exact('.grok-card li',['Mint','Sage']):exact('.grok-card strong:last-child',['Artifact','Shelf'])];
    }else if(tag==='xai:tool_usage_card'){
      src='<'+tag+' id="'+id+'"><xai:tool_name>'+title+'</xai:tool_name></'+tag+'>';
      expect=[{selector:'.grok-card > div:not([class])',includes:title}];
    }else if(tag==='grok-card-list'||tag==='grok-generated-images'){
      const setup=grokSetup(tag==='grok-card-list'?'citation_card_list':'images_card',i);
      src='<'+tag+' data-id="'+setup.ids.join('%2C')+'"></'+tag+'>';expect=setup.expect;metadata=setup.metadata;
    }else{
      const type=['grok-file-card-group','file-mention'].includes(tag)?'rendered_file_card':tag==='image-card'?'image_card':'weather_card';
      const group=tag==='grok-file-card-group'&&i?[id,'appendix','index']:[id];
      metadata={grokCards:Object.fromEntries(group.map((key,j)=>[key,{cardType:type,title,caption:title,url:url+'/'+j,file_name:title+'.pdf',summary:'Archived '+title}]))};
      const attributes=tag==='grok:richcontent'?'type="'+type+'" id="'+id+'"':tag==='grok:render'?'card_type="'+type+'" card_id="'+id+'"':tag==='grok-card'?'data-type="'+type+'" data-id="'+id+'"':
        tag==='grok'?'id="'+id+'"':'data-id="'+group.join('%2C')+'"';
      src='<'+tag+' '+attributes+(i?'></'+tag+'>':'/>');
      expect=[checks('.grok-card[data-grok-family="'+type+'"]'),{selector:'.grok-identity',includes:group.join(', ')}];
      expect.push(type==='rendered_file_card'?attr('a.grok-link','href',[url+'/0']):type==='image_card'?exact('.grok-caption',[title]):{selector:'.grok-fields',includes:title});
    }
    put('grok-tag',tag,i,src,expect,metadata);
  }
  const data={name:title,...(i?{recurrence:'weekly',days:['Monday','Thursday']}:{deadline:'2026-06-01'})};
  put('grok-fence','xaitask',i,fence+'xaitask\n'+JSON.stringify(data)+'\n'+fence,[checks('.grok-card[data-grok-family="automation_card"]'),{selector:'.grok-fields',includes:title},checks('.grok-card button',0)]);
  const setup=grokSetup('citation_card_list',i);
  put('grok-tag','citation-url',i,'[](grok_render_citation_card_json='+JSON.stringify({cardIds:setup.ids})+')',setup.expect,setup.metadata);
  const svg='<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="'+(i?3:2)+'"/></svg>';
  put('grok-artifact','svg',i,'<xaiArtifact title="'+title+'" contentType="image/svg+xml">'+svg+'</xaiArtifact>',[exact('.grok-card > pre[data-svg-fence] code',[svg])]);
  const html='<section><h2>'+title+'</h2><p>Archived document</p></section>';
  put('grok-artifact','html',i,'<xaiArtifact title="'+title+'" contentType="text/html">'+html+'</xaiArtifact>',[exact('.grok-card > pre code',[html]),checks('.grok-card h2',0)]);
  const unknown='<grok:render card_type="future_item" card_id="'+setup.ids[0]+'"/>';
  put('fallback','unknown-grok',i,unknown,[checks('.grok-card'),exact('.grok-source pre code',[unknown])]);
  const changed=genuiMessage({future_family:i?{amount:3,unit:'litres'}:{title}});
  put('fallback','unknown-genui',i,changed,[exact('.rich-archive-source pre',[changed])]);
  const literal='<MemoryCite /> '+marker('cite',ids[i]);
  put('fallback','protected',i,(i?fence+'text\n'+literal+'\n'+fence:String.fromCharCode(96)+literal+String.fromCharCode(96)),[exact('code',[literal]),checks('.rich-native-citation,.rich-citation-unresolved',0)]);
  const unavailable='::page-preview{page_id="page_missing_'+i+'"}';
  put('fallback','unresolved-page',i,unavailable,[checks('aside.rich-page-preview'),checks('.rich-page-preview a',0)]);
  put('fallback','unresolved-reference',i,marker('cite',ids[i]),[checks('.rich-citation-unresolved'),checks('.rich-native-citation a',0)]);
  const fileId=i?'turn7file3':'turn0file4';
  put('fallback','unresolved-file',i,marker('filecite',fileId,i?'L43-L46':'L3'),[checks('span.rich-file-reference'),checks('a.rich-file-reference',0),{selector:'.rich-file-reference',includes:i?'L43-L46':'L3'}]);
  const rawIcon=i?'new-meter':'dial-unknown';
  put('fallback','unknown-icon',i,'<icon name="'+rawIcon+'"/>',[checks('[data-rich-icon="'+rawIcon+'"] .rich-icon-fallback'),checks('[data-rich-icon="'+rawIcon+'"] svg',0)]);
  const changedChart=i?{chartType:'radar',values:[2,8,4]}:{schema:'threadshelf-chart',version:4,type:'area'};
  put('fallback','chart-schema',i,readerMessage(changedChart),[checks('.rich-chart-fallback'),{selector:'.rich-chart-source',includes:i?'radar':'threadshelf-chart'},checks('.rich-chart-viewport',0)]);
  const malformed=i?'<grok:render card_type="weather_card">':'<grok:richcontent type="finance_card">';
  put('fallback','incomplete-grok',i,malformed+'\n\n<box><title>'+title+'</title></box>',[checks('.grok-status'),exact('.grok-source code',[malformed]),exact('.rich-title',[title])]);
}
const readFixture=name=>readFileSync(new URL(name,import.meta.url),'utf8').trim();
for(const i of [0,1]){
  const checklist=readFixture('saved-checklist.txt');
  const progress=readFixture('saved-progress-checklist.txt');
  const score=readFixture('saved-scorecard.txt');
  put('form','checklist',i,i?checklist.replace('Card checklist','Tool issue').replace('DIL.useState([1])','DIL.useState([0,2])').replace('Prepare cards','Count meters').replace('File cards','Seal case'):checklist,[checks('.rich-checklist-row',3),checks('.rich-checklist-row input:checked',i?2:1),{selector:'.rich-checklist header',includes:i?'Tool issue':'Card checklist'}]);
  put('form','progress',i,i?progress.replace('Print inspection','Sample intake').replace('Proof scan','Temperature').replace('Paper stock','Barcode').replace('DIL.useState([])','DIL.useState([1,3,5])'):progress,[checks('.rich-progress-checklist'),checks('.rich-checklist-row',7),attr('.rich-checklist-progress','value',[String(i?3:0)]),{selector:'.rich-checklist header',includes:i?'Sample intake':'Print inspection'}]);
  put('form','scorecard',i,i?score.replace('Card comparison','Field samples').replace('Layout','Turbidity').replace('Contents','Texture').replace('[[1,0],[0,2]]','[[2,1],[90,70]]'):score,[checks('.rich-form-score',4),exact('.rich-form-total',i?['92 / 100','71 / 100']:['1 / 100','2 / 100']),{selector:'.rich-form header',includes:i?'Field samples':'Card comparison'}]);
}


export const htmlTags='p br hr h1 h2 h3 h4 h5 h6 blockquote ul ol li strong b em i u ins del s code pre table thead tbody tfoot tr th td sup sub kbd mark span div small abbr time details summary dl dt dd samp var wbr a'.split(' ');
const wrap=(outer,inner)=>'<'+outer+'>'+inner+'</'+outer+'>';
function htmlFixture(tag,attributes,label){
  let inside=label;
  if(['ol','ul'].includes(tag))inside=wrap('li',label);
  if(tag==='dl')inside=wrap('dt',label)+wrap('dd','Description');
  if(tag==='details')inside=wrap('summary',label)+wrap('p','Expanded content');
  if(tag==='tr')inside=wrap('td',label);
  if(['thead','tbody','tfoot','table'].includes(tag))inside=wrap('tr',wrap('td',label));
  const markup='<'+tag+' '+attributes+'>'+(['br','hr','wbr'].includes(tag)?'':inside+'</'+tag+'>');
  if(['th','td'].includes(tag))return wrap('table',wrap('tbody',wrap('tr',markup)));
  if(tag==='tr')return wrap('table',wrap('tbody',markup));
  if(['thead','tbody','tfoot'].includes(tag))return wrap('table',markup);
  if(tag==='li')return wrap('ol',markup);
  if(['dt','dd'].includes(tag))return wrap('dl',markup);
  if(tag==='summary')return wrap('details',markup);
  return markup;
}
export const stylePairs={
  color:['navy','green'],'background-color':['ivory','pink'],'font-weight':['300','bold'],
  'font-style':['italic','oblique'],'text-decoration':['underline','line-through'],'text-decoration-line':['overline','underline'],
  'text-align':['right','center'],'vertical-align':['super','middle'],
};
for(const [i,title] of labels.entries()){
  for(const tag of htmlTags){
    const lang=i?'ja':'en-GB',dir=i?'auto':'ltr';
    const attrText='title="'+title+'" lang="'+lang+'" dir="'+dir+'"';
    const selector=tag+'[title="'+title+'"]';
    const expect=[checks(selector),attr(selector,'dir',[dir]),attr(selector,'lang',[lang])];
    if(!['br','hr','wbr'].includes(tag))expect.push({selector,includes:title});
    put('safe-html-tag',tag,i,htmlFixture(tag,attrText,title),expect);
  }
  for(const [property,values] of Object.entries(stylePairs)){
    const v=values[i],selector='span[title="'+title+'"]';
    put('safe-html-style',property,i,htmlFixture('span','title="'+title+'" style="'+property+': '+v+'"',title),[{selector,style:property,values:[v]}]);
  }
  const attrs={
    'a.href':urls[i],
    'th.colspan':i?'3':'2','td.colspan':i?'2':'4',
    'th.rowspan':i?'2':'5','td.rowspan':i?'6':'2',
    'th.align':i?'right':'left','td.align':i?'center':'right','th.scope':i?'row':'col',
    'ol.start':i?'23':'-2','li.value':i?'4':'-6','time.datetime':i?'2026-05-23T08:07Z':'2025-09-17','details.open':'',
  };
  for(const [key,v] of Object.entries(attrs)){
    const [tag,property]=key.split('.');
    const attrText=property==='open'?(i?'open="open"':'open'):property+'="'+v+'"';
    put('safe-html-attribute',key,i,htmlFixture(tag,attrText+' title="'+title+'"',title),[attr(tag+'[title="'+title+'"]',property,[v])]);
  }
}


export const binaryOps=['===','!==','==','!=','<=','>=','<','>','+','-','*','/','%'];
for(const i of [0,1]){
  const name=i?'lot':'stock',dataset=i?{a:2,b:4,c:5,items:['Garden','Hill','Reed']}:{a:7,b:3,c:7,items:['Loft','Shelf']};
  const n=name+'.a',b=name+'.b',c=name+'.c';
  const pairs=[
    ['===',n+' === '+c,[true,false]],['!==',n+' !== '+c,[false,true]],
    ['==',n+' == '+c,[true,false]],['!=',n+' != '+c,[false,true]],
    ['<=',n+' <= '+b,[false,true]],['>=',n+' >= '+b,[true,false]],
    ['<',n+' < '+b,[false,true]],['>',n+' > '+b,[true,false]],
    ['+',n+' + '+b,[10,6]],['-',n+' - '+b,[4,-2]],['*',n+' * '+b,[21,8]],['/',n+' / '+b,[7/3,0.5]],['%',n+' % '+b,[1,2]],
    ['unary-plus','+'+n,[7,2]],['unary-minus','-'+b,[-3,-4]],['precedence','('+n+' - '+b+') * '+c,[28,-10]],
    ['min','Math.min('+n+','+b+')',[3,2]],['max','Math.max('+n+','+b+')',[7,4]],
    ['ceil','Math.ceil('+n+' / '+b+')',[3,1]],['floor','Math.floor('+n+' / '+b+')',[2,0]],
    ['fixed','('+n+' / '+b+').toFixed('+(i?3:2)+')',['2.33','0.500']],
    ['locale','('+n+' * 1000.25).toLocaleString("'+(i?'de-DE':'en-US')+'")',['7,001.75','2.000,5']],
    ['conditional',n+' <= '+b+' ? "Lower" : "Upper"',['Upper','Lower']],
    ['static-index',name+'.items[1]',['Shelf','Hill']],
    ['computed-index','["North","East","South","West"]['+n+' % 4]',['West','South']],
  ];
  const start='<box>{#each ['+JSON.stringify(dataset)+'] as '+name+'}';
  for(const [op,expression,values] of pairs){
    put('expression',op,i,start+'<text>{'+expression+'}</text>{/each}</box>',[exact('.rich-box .rich-text',[String(values[i])])]);
  }
  const tick=String.fromCharCode(96),percent=tick+'$'+'{'+n+' * 4}%'+tick;
  put('expression','percent',i,start+'<box width={'+percent+'}><text>'+labels[i]+'</text></box>{/each}</box>',[{selector:'.rich-box .rich-box',style:'width',values:[i?'8%':'28%']}]);
  const count=i?4:2,index=i?'ordinal':'index',item=i?'plot':'row',list=Array.from({length:count},(_,j)=>String(j));
  const forms=[
    ['slots','Array.from({length:'+count+'})',index],
    ['range','Array.from({length:'+count+'},(unused,'+index+')=>'+index+')',item],
    ['literal',JSON.stringify(list),item],
  ];
  for(const [type,sequence,display] of forms){
    put('expression','each-'+type,i,'<box>{#each '+sequence+' as '+item+','+index+'}<text>{'+display+'}</text>{/each}</box>',[exact('.rich-text',list)]);
  }
  const objectRows=i?[{name:'Aloe',qty:2},{name:'Lily',qty:0},{name:'Mint',qty:4}]:[{name:'Cabinet',qty:0},{name:'Loft',qty:9}];
  const selected=objectRows.filter(r=>r.qty>0).map(r=>r.name);
  const conditional='<box>{#each '+JSON.stringify(objectRows)+' as '+item+'}{#if '+item+'.qty > 0}<text>{'+item+'.name}</text>{/if}{/each}</box>';
  put('expression','each-filter',i,conditional,[exact('.rich-text',selected)]);
}


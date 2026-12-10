'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const page=vm.createContext({URL,atob,crypto:require('node:crypto').webcrypto});
page.window=page;
for(const file of ['vendor/marked.umd.js','vendor/reader-rich.js','renderer/message-visibility.js','renderer/content.js'])
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),page,{filename:file});
const run=(code)=>vm.runInContext(code,page);
test('Alternative attaches gallery and source captions only to the exact original in a multi-role server turn',()=>{
  const result=run(`(()=>{
    const record={id:'source-message',author:{role:'assistant'},metadata:{content_references:[
      {type:'image_group',images:[{image_result:{title:'Fictional caption',content_url:'https://images.example.test/saved.jpg',url:'https://example.test/gallery'}}]},
      {type:'sources_footnote',sources:[{url:'https://example.test/note',title:'Fictional source'}]}]}};
    const turn={source_node_id:'right',source_message_id:record.id,user:'Original question',ai:'Original answer'};
    const thread={raw:{mapping:{right:{message:record},other:{message:{...record,id:'other-message'}}}},turns:[turn,{...turn,source_node_id:'other'}]};
    const before=JSON.stringify(thread),messages=TSAContent.normalize(thread);
    return {captions:messages.map(m=>m.richContext.imageGroups?.[0].images[0].title||''),
      sources:messages.map(m=>m.richContext.sourceList?.[0].title||''),
      saved:TSAContent.plainText(thread),same:JSON.stringify(thread)===before};
  })()`);
  assert.deepEqual(Array.from(result.captions),['','Fictional caption','','']);
  assert.deepEqual(Array.from(result.sources),['','Fictional source','','']);
  assert.equal(result.same,true);assert.match(result.saved,/Original answer/);assert.doesNotMatch(result.saved,/Fictional (caption|source)/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');

const page = vm.createContext({URL, atob, crypto:require('node:crypto').webcrypto});
page.window = page;
for (const name of ['vendor/marked.umd.js','vendor/reader-rich.js','renderer/message-visibility.js','renderer/content.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),page,{filename:name});
}
const typed = {
  type:'image_group',prefix:'genui',images:[
    {image_result:{title:'damaged\uFFFD',url:'https://caption.example/first'}},
    {image_result:{title:'אבג',url:'https://caption.example/second'}},
    {image_result:{title:'\uFFFD',caption:'Intact alternate'}},
  ],
};
function normalize(records,role='assistant') {
  const message={id:'archived-reply',author:{role},content:{content_type:'text',parts:['answer']},metadata:{content_references:records}};
  const turn={source_node_id:'reply-node', source_message_id:message.id};
  const thread={raw:{turns:[turn],raw:{mapping:{'reply-node':{message}}}},turns:[
    {...turn,thinking:'reasoning'},{...turn,ai:'answer'}
  ]};
  const before=JSON.stringify(thread);
  const results=vm.runInContext('TSAContent.normalize('+before+')',page);
  assert.equal(JSON.stringify(thread),before);
  return JSON.parse(JSON.stringify(results));
}
test('Alternative resolves a reimported envelope to the final answer and keeps every saved card',()=>{
  const messages=normalize([typed]);
  assert.equal(messages.length,2);
  assert.equal(messages[0].richContext.imageGroups,undefined);
  assert.equal(messages[1].richContext.imageGroups[0].requestCandidate,true);
  assert.deepEqual(messages[1].richContext.imageGroups[0].images.map(x=>x.title),['caption.example','אבג','Intact alternate']);
  assert.equal(messages[1].richContext.imageGroups[0].images[0].source,'https://caption.example/first');
});
test('unverified roles, multiple records and invalid explicit anchors stay outside implicit matching',()=>{
  for(const [records,role] of [[[typed],'tool'],[[typed,typed],'assistant'],[[{...typed,start_idx:1}],'assistant'],
                             [[{...typed,prefix:'unspecified'}],'assistant']]){
    const group=normalize(records,role)[1].richContext.imageGroups[0];
    assert.equal(group.requestCandidate,undefined);
    assert.equal(group.anchor,undefined);
  }
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const src=name=>fs.readFileSync(path.join(__dirname,'../release',name),'utf8');
const manifest=JSON.parse(src('manifest.json'));
const cafe={id:1,url:'https://app.ovice.com/ws/test/@pos-123'};
const lobby={id:2,url:'https://example-space.ovice.in/lobby/guest'};
function mock(tabs=[cafe],allowed=true){
  const injections=[],messages=[],windows=[],queries=[],ready=new Set();
  let install,click;
  const chrome={
    action:{onClicked:{addListener:f=>click=f}},
    runtime:{getURL:x=>x,getManifest:()=>manifest,onInstalled:{addListener:f=>install=f}},
    tabs:{query:async q=>{queries.push(q.url);return tabs},
      sendMessage:(id,m,o,cb)=>{messages.push([id,m.type,o.frameId]);cb(ready.has(id));}},
    windows:{create:o=>windows.push(o.url)},
    scripting:{executeScript:async o=>{injections.push(o);if(!allowed)throw Error('blocked');ready.add(o.target.tabId)}}
  };
  const ctx=vm.createContext({chrome,URL,importScripts:n=>vm.runInContext(src(n),ctx)});
  vm.runInContext(src('worker.js'),ctx);
  return {install,click,messages,windows,injections,ready,queries};
}
for(const reason of ['install','update'])test(reason+' loads only open workspace top frames without opening a panel',async()=>{
  const t=mock([cafe,lobby,{id:3,url:'https://notovice.in/'},{id:4,url:'https://foo.ovice.in/'},{...cafe,id:5,discarded:true},{id:6}]);
  await t.install({reason});
  assert.deepEqual(t.queries,[manifest.host_permissions]);
  assert.deepEqual(t.injections.map(i=>i.target.tabId),[1,4]);
  assert.ok(t.injections.every(i=>i.files===manifest.content_scripts[0].js && i.target.frameIds.join()==='0'));
  assert.equal(t.messages.length+t.windows.length,0);
  await t.click(cafe);
  assert.deepEqual(t.messages,[[1,'toggle-breakout',0]]);
  assert.equal(t.injections.length,2);
});
test('missed install attaches and retries once on click',async()=>{
 const t=mock(); await t.click(cafe);
 assert.deepEqual(t.messages,[[1,'toggle-breakout',0],[1,'toggle-breakout',0]]);
 assert.equal(t.injections.length,1);assert.equal(t.windows.length,0);
});
test('blocked page gets refresh hint and no automatic navigation',async()=>{
 const t=mock([cafe],false);await t.click(cafe);assert.deepEqual(t.windows,['popup.html#refresh']);
});
test('unrelated pages and browser updates do not inject',async()=>{
 const t=mock();await t.install({reason:'chrome_update'});await t.click(lobby);await t.click({id:7});
 assert.equal(t.queries.length+t.injections.length,0);assert.deepEqual(t.windows,['popup.html','popup.html']);
});
test('existing kettle ignores repeat injection',()=>{
 const chrome={runtime:{}};
 vm.runInNewContext(src('kettle.js'),{chrome,breakoutKettle:{runtime:chrome.runtime}});
});

test('default kettle follows room heading, clears long titles and respects manual positions',()=>{
 const js=src('kettle.js');
 const source=js.slice(js.indexOf('  const margins ='),js.indexOf('  function save(p)'));
 const drawer={matches:()=>false,querySelector:()=>({}),getBoundingClientRect:()=>({left:1090})};
 let right=1260, x;
 const heading={textContent:'🐰🕳 兔子洞',parentElement:drawer,closest:()=>drawer,
  getBoundingClientRect:()=>({left:1150,right,width:right-1150,top:80,height:25})};
 const context=vm.createContext({innerWidth:1512,innerHeight:785,host:{isConnected:true,style:{
  setProperty:(k,v)=>{if(k==='--kettle-x')x=parseInt(v)}
 }},drag:null,pref:null,document:{querySelectorAll:()=>[heading],
 createRange:()=>({selectNodeContents(){},getBoundingClientRect:heading.getBoundingClientRect})}});
 vm.runInContext(source+'place()',context);assert.equal(x,1266);
 right=1475;vm.runInContext('place()',context);assert.ok(x+48<1090);
 context.pref={x:0.5,y:0.5};vm.runInContext('place()',context);assert.equal(x,732);
});

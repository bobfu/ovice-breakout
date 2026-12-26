// Synthetic popup and Chrome API fixtures. Node 20+, no browser or external packages.
// Run with node --test work/tests/popup.test.cjs
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = new vm.Script(readFileSync(path.join(__dirname, '../release/popup.js'), 'utf8')+'\nbindBreakout(document, panel);', {filename:'popup.js'});
const names = ['Ada', 'Bao', '旅人', 'Jules', 'Terra'];

class Control {
  constructor(id) {
    this.id = id;
    this.handlers = {};
    this.textContent = '';
    this.value = id === 'groupSizeInput' ? '3' : id === 'minutesInput' ? '15' : '';
    this.disabled = id === 'copyButton';
    this.hidden = false;
    this.dataset = {};
    this.attributes = {};
  }
  get valueAsNumber() { return this.value.trim() ? Number(this.value) : NaN; }
  stepDown() { this.value = String(this.valueAsNumber - 1); }
  stepUp() { this.value = String(this.valueAsNumber + 1); }
  set innerHTML(value) { throw Error('No HTML injection in popup'); }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  removeAttribute(k) { delete this.attributes[k]; }
  focus() { this.focused = true; }
  select() { this.selected = true; }
  addEventListener(type, listener) { (this.handlers[type] ??= []).push(listener); }
  async dispatch(type) {
    const event = {type, isTrusted:true, detail:1, target: this, currentTarget: this, preventDefault() {}};
    for (const fn of this.handlers[type] || []) await fn.call(this, event);
    if (this['on' + type]) await this['on' + type](event);
    await new Promise(resolve => setImmediate(resolve));
  }
  async click() { if (!this.disabled && !this.hidden) await this.dispatch('click'); }
}

function fixture(now = Date.now()) {
  const ids = [...readFileSync(path.join(__dirname,'../release/popup.html'),'utf8').matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  const original = ['setup','back','more','audience','chatButton','kettles','resultRow','lessPeople','morePeople','lessMinutes','moreMinutes','minutesInput','groupSizeInput','groupButton','demoButton','copyButton','result','status','summary','fallback','namesInput','manualButton'];
  const ui = Object.fromEntries(ids.map(id => [id, new Control(id)]));
  ui.fallback.hidden = true;
  const calls = {queries: [], injections: [], copies: [], logs: []};
  const state = {
    tab: {id: 42, url: 'https://app.ovice.com/ws/demo-space'},
    data: [{result: {success: true, names: [...names]}}],
    denied: false, clipboardDenied: false
  };
  state.closed = 0;
  const panel = {
    alive: () => !state.closed,
    async publish(text, alive, syncTime, signal, manual) {
      state.manual=manual;
      assert.equal(calls.copies.at(-1),text);
      if (state.chatFailed) throw Error('[C5] 未选择全员');
      state.prepared = text;
      state.syncTime=syncTime;
      const submit=()=>{assert.equal(alive(),true);state.sent=(state.sent||0)+1;return !state.unclear;};
      submit.cancel=()=>true;
      submit.dispose=()=>{state.disposed=true;};
      return submit;
    },
    close: () => { state.closed++; },
    async read() {
      calls.injections.push('read');
      if (state.waitForInjection) await state.waitForInjection;
      if (state.denied) throw Error('Sensitive browser error');
      return state.data[0]?.result;
    }
  };
  const navigator = { clipboard: { async writeText(text) {
    calls.copies.push(text);
    if (state.waitForCopy) await state.waitForCopy;
    if (state.clipboardDenied) throw Error('Sensitive clipboard error');
  } } };
  const document = {getElementById(id) { assert.ok(ui[id], 'Unknown popup control ' + id); return ui[id]; }};
  const console = new Proxy({}, { get: () => (...args) => calls.logs.push(args) });
  let timer;
  panel.signal={addEventListener(){}};
  const context = { panel, document, navigator, URL, console, setTimeout, clearTimeout,
    setInterval(cb){timer=cb}, breakoutKettle:{setMode(mode){state.mode=mode}} };
  context.Date = class extends Date { static now() { return now; } };
  context.window = context;
  source.runInNewContext(context, {timeout: 1000});
  return {...ui, calls, state, isWorkspace: context.isWorkspace, advance: ms=>{ now+=ms;timer(); }};
}

test('opening the popup does not query Chrome, touch the clipboard or log', () => {
  const f = fixture();
  assert.deepEqual(f.calls, {queries: [], injections: [], copies: [], logs: []});
  assert.equal(f.copyButton.disabled, true);
});
test('demo is available without access to any tab', async () => {
  const f = fixture();
  f.state.tab = null;
  await f.demoButton.click();
  assert.match(f.result.textContent, /001\./);
  assert.deepEqual(f.calls, {queries: [], injections: [], copies: [], logs: []});
});
test('consent reads once, makes groups of requested size and remains open after copy', async () => {
  const f = fixture();
  f.groupSizeInput.value = '2';
  await f.groupButton.click();
  assert.deepEqual(f.calls.queries, []);
  assert.equal(f.calls.injections.length, 1);
  assert.equal(f.calls.injections[0], 'read');
  const text = f.result.textContent;
  const groups = [...text.matchAll(/^\d{3}\. (.+)$/gm)].map(m => m[1].replace(/\s*\/\s*$/, '').split(' - '));
  assert.deepEqual(groups.map(g => g.length), [2,2,1]);
  assert.deepEqual(groups.flat().sort(), [...names].sort());
  assert.match(text, /\d{2}:\d{2}/);
  assert.deepEqual(f.calls.copies, []);
  await f.copyButton.click();
  assert.equal(f.state.closed, 0);
  assert.deepEqual(f.calls.copies, [text]);
  assert.deepEqual(f.calls.logs, []);
});
test('invalid sizes never invoke ovice or reuse a previous result', async () => {
  for (const value of ['', '0', '-2', '2.5', 'NaN', 'Infinity', '9007199254740992']) {
    const f = fixture();
    f.groupSizeInput.value = value;
    await f.groupButton.click();
    assert.equal(f.calls.queries.length, 0, value);
    assert.equal(f.result.textContent, '', value);
    assert.ok(f.status.textContent, value);
    assert.equal(f.copyButton.disabled, true, value);
  }
});
test('permits production, RC and legacy ovice workspaces', async () => {
  for (const url of ['https://app.ovice.com/ws/test?abc=1','https://app.rc.ovice.com/ws/example','https://test.ovice.in/']) {
    const f = fixture();
    assert.equal(f.isWorkspace(url), true, url);
  }
});
test('rejects lookalikes, credentials, wrong ports, insecure and non-space URLs', async () => {
  for (const url of ['https://evil.test/?next=app.ovice.com/ws/x','https://app.ovice.com.evil.test/ws/x',
    'https://test.ovice.in.evil.test/', 'https://evilovice.in/', 'https://ovice.in/',
    'https://user@app.ovice.com/ws/x', 'https://user:pwd@test.ovice.in/',
    'https://app.ovice.com:444/ws/x', 'https://test.ovice.in:8080/',
    'http://app.ovice.com/ws/x', 'https://app.ovice.com/ws/', 'https://app.ovice.com/settings',
    'https://admin.ovice.com/ws/a', 'chrome://extensions/', 'invalid', undefined]) {
    const f = fixture();
    assert.equal(f.isWorkspace(url), false, url);
  }
});
test('failed read, empty response and panel errors clear previous names', async () => {
  for (const state of [{denied:true}, {data:[]}, {data:[{result:{success:true, names:[]}}]}, {data:[{result:{success:false,error:'列表不可用'}}]}]) {
    const f = fixture();
    await f.groupButton.click();
    assert.match(f.result.textContent,/Ada/);await f.endSession.click();
    Object.assign(f.state, state);
    await f.groupButton.click();
    assert.equal(f.result.textContent, '');
    assert.equal(f.copyButton.disabled, true);
    assert.equal(f.groupButton.disabled, false);
    assert.ok(f.status.textContent);
    assert.doesNotMatch(f.status.textContent, /Sensitive|Ada/);
    await f.copyButton.click();
    assert.deepEqual(f.calls.copies, []);
    assert.deepEqual(f.calls.logs, []);
  }
});
test('clipboard rejection offers manual copy and keeps the displayed result', async () => {
  const f = fixture();
  f.state.clipboardDenied = true;
  await f.groupButton.click();
  const text = f.result.textContent;
  await f.copyButton.click();
  assert.equal(f.state.closed, 0);
  assert.deepEqual(f.calls.copies, [text]);
  assert.equal(f.result.textContent, text);
  assert.match(f.status.textContent, /手动|选中|选择/);
  assert.doesNotMatch(f.status.textContent, /Sensitive/);
  assert.deepEqual(f.calls.logs, []);
});
test('names containing markup are rendered as text', async () => {
  const f = fixture();
  f.state.data[0].result.names = ['<b>example</b>'];
  await f.groupButton.click();
  assert.match(f.result.textContent, /<b>example<\/b>/);
});
test('editing size hides results and prevents copying until saved', async () => {
  const f = fixture();
  await f.groupButton.click();
  assert.match(f.summary.textContent, /5.*2/);
  await f.edit.click();f.groupSizeInput.value = '1';
  await f.groupSizeInput.dispatch('input');
  await f.copyButton.click();
  assert.match(f.result.textContent,/Ada/);
  assert.equal(f.result.hidden, true);
  await f.groupButton.click();assert.match(f.summary.textContent,/5.*5/);
  assert.deepEqual(f.calls.copies, []);
});
test('repeated clicks do not start parallel roster reads', async () => {
  const f = fixture();
  let release;
  f.state.waitForInjection = new Promise(resolve => {release = resolve;});
  const first = f.groupButton.click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.groupButton.disabled, true);
  assert.equal(f.demoButton.disabled, true);
  assert.equal(f.groupSizeInput.disabled, true);
  const second = f.groupButton.click();
  release();
  await Promise.all([first,second]);
  assert.equal(f.calls.injections.length, 1);
  assert.equal(f.groupButton.disabled, false);
  assert.equal(f.demoButton.disabled, false);
  assert.equal(f.groupSizeInput.disabled, false);
});
test('delayed clipboard response cannot overwrite a new result status', async () => {
  const f = fixture();
  let release;
  await f.groupButton.click();
  f.state.waitForCopy = new Promise(resolve => {release = resolve;});
  const copy = f.copyButton.click();
  await f.demoButton.click();
  const expected = f.status.textContent;
  assert.ok(f.demoButton.disabled);
  release();
  await copy;
  assert.match(f.status.textContent,/已复制/);
  assert.equal(f.state.closed, 0);
});
test('failed roster read enables local input with no additional tab or clipboard access', async () => {
  const f=fixture();
  assert.equal(f.fallback.hidden,true);
  f.state.data=[{result:{success:false,error:'[T3] 未识别到在线标签'}}];
  await f.groupButton.click();
  assert.equal(f.fallback.hidden,false);
  assert.match(f.status.textContent,/T3/);
  f.namesInput.value=' \n';
  await f.manualButton.click();
  assert.equal(f.copyButton.disabled,true);
  f.namesInput.value='Ada\r\n阿青\n Ada\n小明\nJo\n\n';
  await f.manualButton.click();
  assert.match(f.summary.textContent,/手动.*4.*2/);
  assert.equal((f.result.textContent.match(/Ada/g)||[]).length,1);
  assert.equal(f.calls.injections.length,1);
  assert.equal(f.calls.queries.length,0);
  assert.deepEqual(f.calls.copies,[]);
  await f.copyButton.click();
  assert.deepEqual(f.calls.copies,[f.result.textContent]);
  await f.endSession.click();
  assert.equal(f.copyButton.disabled,true);
  await f.demoButton.click();
  assert.equal(f.namesInput.value,'');
  assert.equal(f.fallback.hidden,true);
});

test('defaults to 3 per group and 15 minutes, including the first copy', async () => {
  const f=fixture(new Date(2026,11,26,14,50).getTime());
  assert.equal(f.groupSizeInput.valueAsNumber,3);
  assert.equal(f.minutesInput.valueAsNumber,15);
  await f.groupButton.click();
  assert.match(f.result.textContent,/15:05/);
  assert.match(f.summary.textContent,/5.*2/);
  await f.copyButton.click();
  assert.deepEqual(f.calls.copies,[f.result.textContent]);
});
test('choose both values before a round; edits invalidate the old round until the next click', async()=>{
  const f=fixture(new Date(2026,11,26,14,50).getTime());
  f.groupSizeInput.value='2';
  f.minutesInput.value='27';
  await f.groupButton.click();
  assert.match(f.summary.textContent,/5.*3/);
  assert.match(f.result.textContent,/15:17/);
  await f.edit.click();f.minutesInput.value='10';
  await f.minutesInput.dispatch('input');
  assert.equal(f.resultRow.hidden,true);
  await f.copyButton.click();
  assert.equal(f.calls.copies.length,0);
  assert.equal(f.calls.injections.length,1);
  await f.groupButton.click();
  assert.match(f.result.textContent,/15:00/);
  assert.equal(f.calls.injections.length,1);
});
test('input validation happens before any roster access', async()=>{
  const f=fixture();
  for (const value of ['','0','-1','2.25','1441']) {
    f.minutesInput.value=value;
    await f.groupButton.click();
    assert.match(f.status.textContent,/分钟/);
  }
  assert.equal(f.calls.queries.length,0);
});
test('custom minutes in sample and manual modes, including rollover past midnight', async()=>{
  const f=fixture(new Date(2026,11,31,23,51).getTime());
  f.minutesInput.value='10';
  await f.demoButton.click();
  assert.match(f.result.textContent,/明天 00:01/);
  await f.endSession.click();f.state.data=[];
  await f.groupButton.click();
  f.namesInput.value='甲\n乙';
  f.minutesInput.value='1';
  await f.manualButton.click();
  assert.match(f.result.textContent,/23:52/);
  await f.edit.click();f.minutesInput.value='1440';
  await f.minutesInput.dispatch('input');
  await f.groupButton.click();
  assert.match(f.result.textContent,/明天 23:51/);
});
test('duration input is locked during an online read', async()=>{
  const f=fixture();
  let resolve;
  f.state.waitForInjection=new Promise(done=>{resolve=done});
  const run=f.groupButton.click();
  await new Promise(done=>setImmediate(done));
  assert.equal(f.minutesInput.disabled,true);
  resolve();
  await run;
  assert.equal(f.minutesInput.disabled,false);
});

test('default two kettles, one through 2 people, three from 4 up; settings never read the tab',async()=>{
  const f=fixture();
  assert.equal(f.kettles.dataset.level,'2');
  for (const [button,count,level] of [
    ['lessPeople',2,1],['lessPeople',1,1],['lessPeople',1,1],['morePeople',2,1],
    ['morePeople',3,2],['morePeople',4,3],['morePeople',5,3],['morePeople',6,3]
  ]) {
    await f[button].click();
    assert.equal(f.groupSizeInput.valueAsNumber,count);
    assert.equal(f.kettles.dataset.level,String(level));
    assert.equal(f.lessPeople.disabled,count===1);
  }
  for(const [input,level] of [['2','1'],['3','2'],['','2'],['10','3']]){
    f.groupSizeInput.value=input;
    await f.groupSizeInput.dispatch('input');
    assert.equal(f.kettles.dataset.level,level);
  }
  assert.deepEqual(f.calls,{queries:[],injections:[],copies:[],logs:[]});
});
test('plus/minus set size and duration before grouping; old results cannot be copied after editing',async()=>{
  const f=fixture(new Date(2026,11,26,14,50).getTime());
  await f.lessPeople.click();
  await f.moreMinutes.click();
  await f.groupButton.click();
  assert.equal(f.resultRow.hidden,false);
  assert.match(f.summary.textContent,/5.*3/);
  assert.match(f.result.textContent,/15:06/);
  await f.copyButton.click();
  assert.deepEqual(f.calls.copies,[f.result.textContent]);
  await f.edit.click();await f.lessMinutes.click();
  assert.equal(f.resultRow.hidden,true);
  await f.copyButton.click();
  assert.equal(f.calls.copies.length,1);
  await f.back.click();await f.endSession.click();
  await f.morePeople.click();
  assert.equal(f.copyButton.disabled,true);
  assert.equal(f.result.hidden,true);
});
test('all steppers lock while loading and respect min and max afterwards',async()=>{
  const f=fixture();
  f.minutesInput.value='1440';
  await f.minutesInput.dispatch('input');
  assert.ok(f.moreMinutes.disabled);
  let done;
  f.state.waitForInjection=new Promise(resolve=>{done=resolve});
  const pending=f.groupButton.click();
  await new Promise(resolve=>setImmediate(resolve));
  for (const button of [f.lessPeople,f.morePeople,f.lessMinutes,f.moreMinutes]) {
    assert.equal(button.disabled,true);
    await button.click();
  }
  done();
  await pending;
  assert.equal(f.lessPeople.disabled,false);
  assert.equal(f.morePeople.disabled,false);
  assert.equal(f.lessMinutes.disabled,false);
  assert.equal(f.moreMinutes.disabled,true);
  f.minutesInput.value='1';
  await f.minutesInput.dispatch('input');
  assert.equal(f.lessMinutes.disabled,true);
  assert.equal(f.moreMinutes.disabled,false);
});
test('sample cannot post; real round requires second visible action and cannot send twice',async()=>{
 const f=fixture();
 await f.demoButton.click();
 assert.ok(f.chatButton.hidden);await f.endSession.click();
 await f.groupButton.click();
 assert.ok(!f.chatButton.hidden);
 await f.chatButton.click();
 assert.equal(f.state.prepared,f.result.textContent);
 assert.equal(f.state.sent,undefined);
 await f.chatButton.click();
 assert.equal(f.state.sent,undefined);
 f.advance(1000);
 await f.chatButton.click();
 await f.chatButton.click();
 assert.equal(f.state.sent,1);
 assert.equal(f.state.closed,0);
 assert.deepEqual(f.calls.copies,[f.result.textContent]);
 assert.ok(!f.copyButton.disabled);
});
test('cannot edit settings until a prepared draft is cancelled',async()=>{
 const f=fixture();
 await f.groupButton.click();
 await f.chatButton.click();
 f.advance(1000);
 assert.ok(f.edit.disabled);await f.cancelDraft.click();await f.edit.click();
 assert.ok(f.chatButton.hidden);
 await f.chatButton.click();
 assert.equal(f.state.sent,undefined);
});
test('no kettle on lobby and sign-in screens',()=>{
 const f=fixture();
 for (const url of ['https://app.ovice.com/ws/example-space/lobby/guest','https://example-space.ovice.in/lobby/guest','https://app.ovice.com/ws/example-space/lobby/devices']) assert.ok(!f.isWorkspace(url));
 assert.ok(f.isWorkspace('https://app.ovice.com/ws/example-space/@pos-abc'));
});
test('clipboard survives a failed chat attempt and the panel allows retry',async()=>{
 const f=fixture();
 await f.groupButton.click();
 f.state.chatFailed=true;
 await f.chatButton.click();
 assert.match(f.status.textContent,/已复制.*C5/);
 assert.deepEqual(f.calls.copies,[f.result.textContent]);
 assert.equal(f.state.closed,0);
 assert.equal(f.chatButton.disabled,false);
 assert.equal(f.copyButton.disabled,false);
 f.state.chatFailed=false;
 await f.chatButton.click();
 assert.equal(f.state.prepared,f.result.textContent);
});
test('denied clipboard stops before entering a partial mention; both actions remain available',async()=>{
 const f=fixture();
 await f.groupButton.click();
 f.state.clipboardDenied=true;
 await f.chatButton.click();
 assert.match(f.status.textContent,/未能复制/);
 assert.equal(f.state.prepared,undefined);
 assert.equal(f.chatButton.disabled,false);
 assert.equal(f.copyButton.disabled,false);
 assert.equal(f.state.closed,0);
});
test('one full preview matches copied and prepared text, audience is separate',async()=>{
 const f=fixture(new Date(2026,11,26,14,50).getTime());
 await f.groupButton.click();
 assert.ok(f.setup.hidden && f.back.hidden && !f.result.hidden);
 assert.match(f.result.textContent,/15:05/);
 assert.ok(!f.audience.hidden);
 const original=f.result.textContent;
 await f.copyButton.click();
 assert.equal(f.calls.copies[0],original);
 await f.sendCopy.click();
 assert.equal(f.state.prepared,original);
 assert.ok(!f.audience.hidden);
 assert.equal(f.result.textContent,original);
 await f.endSession.click();
 assert.ok(f.audience.hidden);
 assert.ok(!f.setup.hidden && f.back.hidden && f.resultRow.hidden);
 assert.equal(f.result.textContent,'');
 assert.match(f.status.textContent,/草稿/);
 assert.equal(f.state.sent,undefined);
 await f.groupButton.click();
 await f.chatButton.click();
 assert.equal(f.state.sent,undefined);
 assert.equal(f.chatButton.textContent,'确认发送并通知所有人');
});
test('guide and privacy are separate packaged resources and use safe links',()=>{
 const read=n=>readFileSync(path.join(__dirname,'../release',n),'utf8');
 const manifest=JSON.parse(read('manifest.json'));
 for(const name of ['guide.html','privacy.html']){
  assert.ok(manifest.web_accessible_resources[0].resources.includes(name));
  assert.ok(read('popup.html').includes('href="'+name+'" target="_blank" rel="noopener noreferrer"'));
  assert.doesNotMatch(read(name),/<script|https?:\/\//);
 }
 assert.match(read('guide.html'),/确认发送并通知所有人/);
 assert.match(read('privacy.html'),/使用指南/);
 assert.doesNotMatch(read('privacy.html'),/Home|15 分钟/);
});
test('changing 3 to 1 after publishing creates a fresh one-person-per-line draft',async()=>{
 const f=fixture();
 for(const size of [3,1,2,3,1]){
   if(f.state.sent)await f.edit.click();
   while(f.groupSizeInput.valueAsNumber>size)await f.lessPeople.click();
   while(f.groupSizeInput.valueAsNumber<size)await f.morePeople.click();
   await f.groupButton.click();
   const rows=f.result.textContent.trim().split('\n\n').at(-1).split(' / \n');
   assert.equal(rows.length,Math.ceil(names.length/size));
   const members=rows.flatMap((line,i)=>{
     assert.ok(line.startsWith(String(i+1).padStart(3,'0')+'. '));
     const group=line.slice(5).split(' - ');
     assert.equal(group.length,Math.min(size,names.length-size*i));
     return group;
   });
   assert.deepEqual(members.sort(),[...names].sort());
   await f.chatButton.click();
   assert.equal(f.state.prepared,f.result.textContent);
   assert.equal(f.calls.copies.at(-1),f.state.prepared);
   assert.equal(f.state.sent||0,f.calls.copies.length-1);
   f.advance(800);await f.chatButton.click();
   assert.equal(f.state.sent,f.calls.copies.length);
 }
});
test('pending preview advances, DM freezes its text across minute boundaries including midnight',async()=>{
 for(const [h,m,time] of [[20,32,'20:47'],[23,44,'23:59'],[23,59,'明天 00:14']]){
   const f=fixture(new Date(2026,11,26,h,m,59,900).getTime());
   await f.groupButton.click();
   let preview=f.result.textContent;
   assert.ok(preview.includes('到 '+time+' 下一轮分组'));
   assert.equal(f.chatButton.textContent,'发送结果到聊天框并 at 所有人');
   f.advance(500);assert.notEqual(f.result.textContent,preview);preview=f.result.textContent;
   await f.chatButton.click();
   assert.equal(f.chatButton.textContent,'确认发送并通知所有人');
   assert.equal(f.state.prepared,preview);
   assert.equal(f.calls.copies[0],preview);
   assert.equal(f.state.sent,undefined);
   f.advance(61000);await f.chatButton.click();
   assert.equal(f.state.sent,1);assert.equal(f.result.textContent,preview);
 }
});
test('labels reset after a failed preparation and a new round',async()=>{
 const f=fixture();await f.groupButton.click();f.state.chatFailed=true;
 await f.chatButton.click();assert.equal(f.chatButton.textContent,'发送结果到聊天框并 at 所有人');
 f.state.chatFailed=false;await f.chatButton.click();assert.equal(f.chatButton.textContent,'确认发送并通知所有人');
 await f.endSession.click();await f.groupButton.click();assert.equal(f.chatButton.textContent,'发送结果到聊天框并 at 所有人');
});
test('host adjustment updates preview and the next explicit copy, then disconnects on finish',async()=>{
 const f=fixture(new Date(2026,11,26,20,32).getTime());
 await f.groupButton.click();
 await f.chatButton.click();
 const msg=f.result.textContent;
 const revised=msg.replace('20:47','20:48');
 f.state.syncTime(revised);
 assert.equal(f.result.textContent,revised);
 assert.deepEqual(f.calls.copies,[msg]);
 await f.copyButton.click();
 assert.deepEqual(f.calls.copies,[msg,revised]);
 assert.equal(f.state.sent,undefined);
 await f.endSession.click();
 assert.equal(f.state.disposed,true);
 f.state.syncTime(msg);
 assert.equal(f.result.textContent,'');
});
test('kettle follows live round through draft preview, shuffle, expiry, and delayed confirmation',async()=>{
 const f=fixture();
 await f.groupButton.click();
 const initial=f.result.textContent;
 await f.remix.click();
 assert.notEqual(initial,f.result.textContent);
 assert.equal(f.calls.injections.length,1);
 await f.chatButton.click();assert.equal(f.state.mode,'idle');
 f.advance(710);await f.chatButton.click();assert.equal(f.state.mode,'run');
 f.advance(840000);assert.equal(f.state.mode,'soon');
 f.state.data[0].result.names=['a','b','c','d'];
 await f.nextButton.click();assert.equal(f.calls.injections.length,2);
 assert.equal(f.summary.textContent,'4 人 · 2 组');
 assert.equal(f.owner.textContent,'第 1 轮');assert.equal(f.remaining.textContent,'01:00');
 await f.remix.click();await f.chatButton.click();
 const draft=f.result.textContent;f.advance(60000);
 assert.equal(f.state.mode,'due');f.advance(61000);assert.equal(f.state.mode,'due');
 assert.equal(f.result.textContent,draft);assert.equal(f.chatButton.textContent,'确认发送并通知所有人');
 await f.chatButton.click();assert.equal(f.state.sent,2);assert.equal(f.state.mode,'run');
 assert.equal(f.remaining.textContent,'15:00');
});
test('last round checkbox, first and repeated copy, and finish/reset',async()=>{
 const f=fixture(new Date(2026,11,26,23,59).getTime());await f.groupButton.click();
 const initial=f.result.textContent;f.last.checked=true;await f.last.dispatch('change');
 const last=f.result.textContent;assert.match(last,/15 分钟后（明天 00:14），大家可以自由串组，也可以自行离开/);
 assert.ok(!last.includes('下一轮'));assert.equal(last.split('001.')[1],initial.split('001.')[1]);
 f.last.checked=false;await f.last.dispatch('change');assert.equal(f.result.textContent,initial);
 f.last.checked=true;await f.last.dispatch('change');
 await f.copyButton.click();assert.equal(f.calls.copies[0],last);assert.equal(f.state.mode,'run');
 f.advance(75000);await f.copyButton.click();assert.equal(f.remaining.textContent,'13:45');
 assert.ok(f.nextButton.hidden&&!f.endText.hidden);f.advance(900000);assert.equal(f.state.mode,'due');
 await f.endText.click();assert.equal(f.result.textContent,'');assert.equal(f.state.mode,'idle');
 await f.groupButton.click();assert.equal(f.last.checked,false);assert.equal(f.roundState.textContent,'第 1 轮');assert.equal(f.modeText.textContent,'待发送');
});
test('first copy counts, chat auto-copy does not, failed read leaves the previous timer intact',async()=>{
 const f=fixture();await f.groupButton.click();await f.copyButton.click();
 f.advance(40000);await f.sendCopy.click();assert.equal(f.remaining.textContent,'14:20');
 f.advance(1000);await f.chatButton.click();assert.equal(f.remaining.textContent,'15:00');
 f.state.denied=true;f.advance(3000);await f.nextButton.click();
 assert.equal(f.remaining.textContent,'14:57');assert.equal(f.state.sent,1);assert.equal(f.fallback.hidden,false);
});
test('unverified submission never restarts timer or repeats send',async()=>{
 const f=fixture();f.state.unclear=true;await f.groupButton.click();await f.chatButton.click();f.advance(1000);await f.chatButton.click();
 assert.equal(f.state.mode,'idle');assert.match(f.status.textContent,/暂未确认/);
 assert.ok(f.chatButton.hidden);await f.chatButton.click();assert.equal(f.state.sent,1);
});
test('checked last round in an existing DM draft requires a second explicit send',async()=>{
 const f=fixture();await f.groupButton.click();await f.chatButton.click();f.advance(1500);
 f.last.checked=true;await f.last.dispatch('change');assert.equal(f.state.sent,undefined);assert.match(f.state.prepared,/最后一轮/);
 await f.chatButton.click();assert.equal(f.state.sent,undefined);f.advance(800);await f.chatButton.click();
 assert.equal(f.state.sent,1);assert.ok(f.nextButton.hidden&&!f.endText.hidden);
});
test('duration only preserves teams and does not alter previous clock, even after cancel',async()=>{
 const f=fixture();await f.groupButton.click();await f.copyButton.click();await f.nextButton.click();const s=f.result.textContent;
 await f.edit.click();await f.moreMinutes.click();await f.groupButton.click();
 assert.equal(s.split('001.')[1],f.result.textContent.split('001.')[1]);assert.notEqual(s,f.result.textContent);
 assert.match(f.remaining.textContent,/15:00/);await f.edit.click();await f.morePeople.click();await f.back.click();
 assert.equal(f.edit.textContent,'每组 3 人 · 每轮 16 分钟');assert.equal(f.calls.injections.length,2);
});

test('one click per round, fresh online roster, fresh clock, no repeated send or history',async()=>{
 const f=fixture();
 assert.ok(!f.quick.disabled&&f.endSession.disabled);
 assert.equal(f.remaining.textContent,'15:00');
 await f.quick.click();
 assert.equal(f.state.sent,1);
 assert.equal(f.roundState.textContent,'第 1 轮');
 assert.equal(f.state.prepared,f.calls.copies[0]);
 assert.equal(f.state.prepared,f.result.textContent);
 assert.ok(!f.endText.hidden&&!f.nextButton.hidden);
 await f.quick.click();assert.equal(f.state.sent,1);
 f.advance(900001);
 assert.equal(f.state.mode,'due');
 f.state.data[0].result.names=['六','七','八','九'];
 await f.quick.click();
 assert.equal(f.calls.injections.length,2);
 assert.equal(f.state.sent,2);
 assert.equal(f.roundState.textContent,'第 2 轮');
 assert.equal(f.remaining.textContent,'15:00');
 assert.match(f.state.prepared,/六/);
 assert.doesNotMatch(f.state.prepared,/旅人/);
 assert.equal(f.state.prepared,f.calls.copies[1]);
 assert.equal(f.state.prepared,f.result.textContent);
 await f.endText.click();
 assert.ok(f.setup.hidden===false&&f.endSession.disabled);
 assert.equal(f.result.textContent,'');
 assert.equal(f.state.mode,'idle');
});
test('shortcut uses existing preview or prepared draft with final-round wording',async()=>{
 for(const prepared of [true,false]){
  const f=fixture();
  await f.groupButton.click();await f.remix.click();
  f.last.checked=true;await f.last.dispatch('change');
  const preview=f.result.textContent;
  if(prepared){await f.chatButton.click();f.advance(1000)}
  await f.quick.click();
  assert.equal(f.state.sent,1);assert.equal(f.state.prepared,preview);
  assert.equal(f.calls.copies.length,1);
  assert.equal(f.calls.injections.length,1);
  assert.match(preview,/自由串组/);
  f.advance(2000);assert.ok(f.quick.disabled&&f.nextButton.hidden&&!f.endText.hidden);
  await f.quick.click();assert.equal(f.state.sent,1);
 }
});
test('shortcut respects trust, clipboard failure, unverified status and unreadable roster',async()=>{
 const f=fixture();
 await f.quick.handlers.click[0]({isTrusted:false,detail:1});
 await f.quick.handlers.click[0]({isTrusted:true,detail:2});
 assert.equal(f.calls.injections.length,0);
 await f.demoButton.click();await f.quick.click();assert.equal(f.state.sent,undefined);
 await f.endSession.click();await f.quick.click();assert.equal(f.state.sent,1);
 f.advance(2000);f.state.data=[];await f.quick.click();
 assert.equal(f.state.sent,1);assert.equal(f.calls.copies.length,1);
 assert.equal(f.roundState.textContent,'第 1 轮');
 const g=fixture();g.state.clipboardDenied=true;await g.quick.click();
 assert.equal(g.state.prepared,undefined);
 g.state.clipboardDenied=false;g.state.chatFailed=true;await g.quick.click();
 assert.equal(g.state.sent,undefined);
 g.state.chatFailed=false;g.state.unclear=true;await g.quick.click();g.advance(3000);
 await g.quick.click();assert.equal(g.state.sent,1);assert.equal(g.state.mode,'idle');
 assert.match(g.status.textContent,/暂未确认/);
});
test('parallel shortcut and ordinary actions cannot race during read',async()=>{
 const f=fixture();
 let resume;
 f.state.waitForInjection=new Promise(r=>{resume=r});
 const action=f.quick.click();
 await f.quick.click();await f.groupButton.click();
 assert.equal(f.calls.injections.length,1);
 resume();await action;
 assert.equal(f.state.sent,1);assert.equal(f.calls.copies.length,1);
});

test('pending native edit blocks automatic confirmation and starts once after manual send',async()=>{
 const f=fixture(10000000);
 await f.groupButton.click();await f.chatButton.click();
 const m=f.state.manual, edited=f.result.textContent.replace('001. ','001. 新成员 - ');
 m.changed(true);f.advance(2000);
 assert.ok(f.quick.disabled && f.chatButton.disabled && f.last.disabled);
 assert.equal(f.state.mode,'idle');
 await f.quick.click();await f.chatButton.click();assert.equal(f.state.sent,undefined);
 m.pending(true);f.advance(1000);
 m.sent(10002000,edited);
 assert.equal(f.state.mode,'run');assert.equal(f.remaining.textContent,'14:59');
 assert.equal(f.result.textContent,edited);assert.equal(f.state.sent,undefined);
 assert.equal(f.calls.copies.length,1);assert.notEqual(f.calls.copies[0],edited);
 assert.ok(f.chatButton.hidden&&!f.nextButton.hidden);
 await f.copyButton.click();assert.equal(f.calls.copies[1],edited);
 m.sent(10003000,'duplicate');assert.equal(f.result.textContent,edited);
 await f.nextButton.click();assert.ok(!f.result.textContent.includes('新成员'));
});
test('manual final round takes over from previous timer only when sent',async()=>{
 const f=fixture(10000000);await f.quick.click();f.advance(120000);await f.nextButton.click();
 f.last.checked=true;await f.last.dispatch('change');await f.chatButton.click();
 const m=f.state.manual;m.changed(true);m.pending(true);m.pending(false);
 assert.equal(f.remaining.textContent,'13:00');m.changed(false);
 f.advance(2000);assert.ok(!f.chatButton.disabled);
 m.pending(true);m.sent(10122000,null);f.advance(3000);
 assert.equal(f.remaining.textContent,'14:57');assert.ok(f.quick.disabled&&f.nextButton.hidden);
 assert.ok(!f.endText.hidden);assert.equal(f.state.sent,1);
});
test('cancel or end detaches manual callbacks and invalidates the old message',async()=>{
 for(const id of ['cancelDraft','endSession']){
  const f=fixture();await f.groupButton.click();await f.chatButton.click();
  const m=f.state.manual;await f[id].click();m.sent(Date.now(),'old');
  assert.equal(f.state.mode,'idle');assert.notEqual(f.result.textContent,'old');
 }
});
test('first screen removes disclosure, shortcut exposes full consequence and idle kettle uses tile eight',()=>{
 const f=fixture();assert.ok(f.accessNote.hidden);
 const read=n=>readFileSync(path.join(__dirname,'../release',n),'utf8');
 assert.match(read('popup.html'),/data-tip="一键分组并通知所有人"/);
 assert.doesNotMatch(read('layout.js'),/本机读取在线显示名。闪电/);
 assert.match(read('kettle.js'),/button\[data-mode=idle\] img.*translateX\(-161px\)/);
 assert.match(read('guide.html'),/在 DM 里直接修改分组结果/);
});
test('clearing a DM by hand lets the host refill without starting a timer',async()=>{
 const f=fixture();await f.groupButton.click();await f.chatButton.click();
 const m=f.state.manual;m.cleared();f.advance(4000);
 assert.equal(f.state.mode,'idle');assert.ok(f.cancelDraft.hidden);
 assert.equal(f.chatButton.textContent,'发送结果到聊天框并 at 所有人');
 await f.chatButton.click();assert.equal(f.state.sent,undefined);
 assert.ok(!f.cancelDraft.hidden);assert.notEqual(m,f.state.manual);
 m.sent(Date.now(),null);assert.equal(f.state.mode,'idle');
});

test('manual DM preview collapses extra empty paragraphs without changing names or clipboard until copy',async()=>{
 const f=fixture();await f.groupButton.click();await f.chatButton.click();
 const intro='新一轮分组来啦～ 到 03:19 下一轮分组';
 const note='分组时尽可能让每个人都有分享机会~给彼此反馈~';
 const list='001. 小林 - 阿青 -Mia';
 const text=[intro,note,list].join('\n\n');
 f.state.manual.sent(Date.now(),[intro,note,list].join('\n\n\n\n\n'));
 assert.equal(f.result.textContent,text);
 assert.equal(f.calls.copies.length,1);
 await f.copyButton.click();assert.equal(f.calls.copies[1],text);
});
test('manual final round keeps time on the next line and each group on one line',async()=>{
 const f=fixture();await f.groupButton.click();f.last.checked=true;await f.last.dispatch('change');await f.chatButton.click();
 const intro='最后一轮分组来啦～',time='15 分钟后（03:19），大家可以自由串组，也可以自行离开～';
 const a='001. A  B - 李 / ',b='002. 甲 - 丁 / ',c='003. 新队友';
 f.state.manual.sent(Date.now(),intro+'\n\n'+time+'\n \n\t\n\n改过的一句\n\n\n'+a+'\n\n'+b+'\n\n\n\n'+c);
 assert.equal(f.result.textContent,intro+'\n'+time+'\n\n改过的一句\n\n'+[a,b,c].join('\n'));
});
test('illustration credit follows the help links and sample button only on settings screens',()=>{
 for(const name of ['popup.html','layout.js']){
   const html=readFileSync(path.join(__dirname,'../release',name),'utf8');
   assert.equal(html.split('乔尔事务所').length,2);
   const c=html.indexOf('乔尔事务所');
   for (const label of ['使用指南','隐私政策','试用示例']) assert.ok(html.lastIndexOf(label)>=0 && html.lastIndexOf(label)<c);
   assert.match(html,/class[": ]+="?kettle-credit|class="kettle-credit"|"class": "kettle-credit"/);
 }
});
test('closing settings hides the footer credit along with the help links',()=>{
 const read=n=>readFileSync(path.join(__dirname,'../release',n),'utf8');
 assert.match(read('popup.html'),/<\/nav>\s*<small class="kettle-credit">/);
 for(const name of ['popup.css','layout.js'])assert.ok(read(name).includes('#more[hidden]+.kettle-credit{display:none}'));
});
test('the illustrator link uses a noreferrer new tab and is never rewritten as an extension URL',()=>{
 const read=n=>readFileSync(path.join(__dirname,'../release',n),'utf8');
 assert.match(read('popup.html'),/感谢<a href="https:\/\/quaily.com\/yzhu1015" target="_blank" rel="noopener noreferrer">乔尔事务所<\/a>绘制水壶插画/);
 const fake=()=>({attrs:{},setAttribute(k,v){this.attrs[k]=v},append(...kids){this.kids=(this.kids||[]).concat(kids)}});
 const root=fake();
 const ctx={CSSStyleSheet:class{replaceSync(){}},document:{createElement:fake},chrome:{runtime:{getURL:x=>'extension://'+x}},root};
 require('node:vm').runInNewContext(read('layout.js')+';createBreakoutLayout(root)',ctx);
 const text=JSON.stringify(root.kids);
 assert.ok(text.includes('"href":"https://quaily.com/yzhu1015"'));
 assert.ok(text.includes('"href":"extension://guide.html"') && text.includes('"href":"extension://privacy.html"'));
 assert.ok(text.includes('"src":"extension://round.gif"'));
});

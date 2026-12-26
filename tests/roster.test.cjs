// Run: node --test work/tests/roster.test.cjs (Node 20+, no external packages).
// This suite exercises synthetic ovice markup, not a live workspace or a Chrome profile.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { el, dom } = require('./roster-dom.cjs');
const code = readFileSync(path.resolve(process.argv[2] || path.join(__dirname, '../release/content.js')), 'utf8');
const source = new vm.Script(code + "\nreadOnlineRoster(() => true)", { filename: 'content.js' });
const workspace = 'https://app.ovice.com/ws/demo-space';

function row(name) {
  return el('li', { role: 'listitem', 'data-testid': 'user-list-item' }, el('span', { class: 'name' }, name));
}
function tab(key, title, active) {
  return el('button', {
    role: 'tab', id: 'users-trigger-' + key, 'aria-controls': 'users-content-' + key,
    'aria-selected': String(active), 'data-state': active ? 'active' : 'inactive'
  }, title);
}
function panel(key, ...children) {
  return el('div', { role: 'tabpanel', id: 'users-content-' + key }, ...children);
}
function select(tab, content, active) {
  tab.attrs['aria-selected'] = String(active);
  tab.attrs['data-state'] = content.attrs['data-state'] = active ? 'active' : 'inactive';
  content.hidden = !active;
}
function fixture({ names = ['Alice', '小林', '小林'], room = false, closed = false,
  inactive = false, stuck = false, absent = false, href = workspace } = {}) {
  const clicks = [], leaks = [];
  const unrelated = el('button', { 'aria-label': 'User settings' }, 'Online');
  unrelated.handle = () => leaks.push('unrelated button');
  const outside = el('ul', {role: 'list'}, row('Private conversation'));
  const body = el('body', {}, unrelated, outside);
  const online = tab('online', 'Online', true);
  const fav = tab('favorite', 'Favorite', false);
  const list = el('ul', { role: 'list' }, ...names.map(row));
  const users = panel('online', list);
  const favorites = panel('favorite', row('Private favorite'));
  const tabs = el('div', { role: 'tablist', 'aria-label': 'User List' }, fav, online);
  const allUsers = panel('all', tabs, favorites, users);
  const drawer = el('aside', { 'data-drawer-content': '', 'aria-label': 'User List' }, el('h2', {}, 'User List'));
  select(online, users, !inactive);
  select(fav, favorites, inactive);
  online.handle = type => {
    if (type !== 'mousedown' && type !== 'click') return;
    if (clicks.at(-1) !== 'online') clicks.push('online');
    if (!stuck) { select(fav, favorites, false); select(online, users, true); }
  };
  if (room) {
    const all = tab('all', 'All Users', false);
    const participants = tab('room', 'Room Participants', true);
    const roomPanel = panel('room', row('Room only'));
    drawer.append(el('div', { role: 'tablist', 'aria-label': 'User List' }, participants, all));
    drawer.append(roomPanel);
    select(participants, roomPanel, true);
    select(all, allUsers, false);
    all.handle = type => {
      if (type !== 'mousedown' && type !== 'click') return;
      if (clicks.at(-1) !== 'all') clicks.push('all');
      select(participants, roomPanel, false);
      select(all, allUsers, true);
    };
  }
  drawer.append(allUsers);
  if (closed) {
    drawer.hidden = true;
    const open = el('button', { 'data-testid': 'userList', 'aria-label': 'User List' }, 'User List');
    open.handle = type => { if (type === 'click') { clicks.push('open'); drawer.hidden = false; } };
    body.append(open);
  }
  if (!absent) body.append(drawer);
  const win = dom(body, href, leaks);
  return { clicks, leaks, list, win, drawer, users };
}

async function run(f) {
  const response = await source.runInNewContext(f.win, { timeout: 2000 });
  assert.deepEqual(f.leaks, [], 'unexpected side effects');
  return JSON.parse(JSON.stringify(response));
}
async function rejected(f) {
  const result = await run(f);
  assert.equal(result.success, false);
  assert.match(result.error, /[\u3400-\u9fff]/u);
  assert.doesNotMatch(result.error, /Private|Alice|小林|Room only|<li|<div/);
  assert.ok(!('names' in result));
}

test('uses Online panel only and merges duplicate display names', async () => {
  const f = fixture();
  assert.deepEqual(await run(f), { success: true, names: ['Alice', '小林'] });
  assert.deepEqual(f.clicks, []);
});
test('opens User List and switches Room Participants → All Users → Online', async () => {
  const f = fixture({room: true, closed: true, inactive: true});
  assert.deepEqual(await run(f), {success: true, names: ['Alice', '小林']});
  assert.deepEqual(f.clicks, ['open', 'all', 'online']);
});
test('does not read Favorites when the switch to Online fails', () => rejected(fixture({inactive: true, stuck: true})));
test('does not use other lists when Online is empty', () => rejected(fixture({names: []})));
test('does not click generic user settings when no User List is present', () => rejected(fixture({absent: true})));
test('checks workspace origin and path before any interaction', async () => {
  for (const href of ['https://example.org/?next=ovice.com', 'https://app.ovice.com.evil.example/ws/demo-space',
    'http://app.ovice.com/ws/demo-space', 'https://app.ovice.com:8443/ws/demo-space', 'https://app.ovice.com/account']) {
    const f = fixture({href, closed: true});
    await rejected(f);
    assert.deepEqual(f.clicks, [], href);
  }
});
test('reads a virtual list with small pages and restores scroll position', async () => {
  const everyone = Array.from({length: 19}, (_, i) => 'Person ' + i);
  const f = fixture({names: []});
  const {list} = f;
  list.clientHeight = 160;
  list.scrollHeight = everyone.length * 32;
  let top;
  Object.defineProperty(list, 'scrollTop', {
    get: () => top,
    set: value => {
      top = Math.max(0, Math.min(value, list.scrollHeight - list.clientHeight));
      const start = Math.floor(top / 32);
      list.children = [];
      everyone.slice(start, start + 6).forEach(name => list.append(row(name)));
    }
  });
  list.scrollTop = 64;
  const result = await run(f);
  assert.equal(result.success, true, result.error);
  assert.deepEqual([...result.names].sort(), everyone.sort());
  assert.equal(list.scrollTop, 64);
});
test('contains no console logging, persistence, HTML capture or direct network code', () => {
  assert.doesNotMatch(code, /\b(?:console|localStorage|sessionStorage|indexedDB|outerHTML|innerHTML|fetch|XMLHttpRequest|sendBeacon|WebSocket|chrome\.storage)\b/);
});
test('rejects ambiguous drawers instead of guessing which roster to use', async () => {
  const f = fixture();
  f.win.document.body.append(fixture({names: ['Wrong roster']}).drawer);
  await rejected(f);
});
test('ignores hidden rows, headings and embedded chat logs in the online pane', async () => {
  const f = fixture({ names: ['Online (2)', 'Alice', 'Bob'] });
  const hidden = row('Hidden roster');
  hidden.attrs['aria-hidden'] = 'true';
  f.list.append(hidden);
  f.users.append(el('div', {role: 'log'}, row('Private chat line')));
  assert.deepEqual(await run(f), {success: true, names: ['Alice', 'Bob']});
});
test('aborts if the workspace changes during a tab transition', async () => {
  const f = fixture({ inactive: true });
  const button = f.drawer.querySelector('#users-trigger-online');
  const handle = button.handle;
  button.handle = type => {
    handle(type);
    if (type === 'mousedown') f.win.location.href = 'https://app.ovice.com/ws/another-space';
  };
  await rejected(f);
});
test('does not follow aria-controls to a roster outside of the drawer', async () => {
  const f = fixture();
  f.drawer.querySelector('#users-trigger-online').attrs['aria-controls'] = 'outside';
  f.win.document.body.append(el('div', {id: 'outside'}, row('Private message')));
  await rejected(f);
});

// Variants of a visible Online list. None of these use production names.
function unmarked(f) {
  f.drawer.tagName = 'DIV';
  f.drawer.attrs = {};
  f.drawer.querySelector('h2').tagName = 'SPAN';
  f.drawer.querySelector('[role="tablist"]').attrs = {role:'tablist'};
  return f;
}
async function expectVisible(f) {
  const result = await run(f);
  assert.deepEqual(result, { success:true, names:['Alice','小林'] });
  assert.deepEqual(f.clicks, []);
}
test('already open: linked Online pane in a plain div without drawer metadata', async () => {
  const f = unmarked(fixture());
  f.drawer.querySelector('span').text = '';
  await expectVisible(f);
});
test('already open: nested test id in a selected Online button must not count as two controls', async () => {
  const f = fixture();
  f.drawer.querySelector('#users-trigger-online').append(el('span', {'data-testid':'online-tab'},'Online'));
  await expectVisible(f);
});
test('already open: Online control in a list item, with state on wrapper', async () => {
  const f = fixture();
  const bar = f.drawer.querySelector('[role="tablist"]');
  const online = bar.children.pop();
  delete online.attrs['aria-selected'];
  delete online.attrs['data-state'];
  bar.append(el('li',{class:'Mui-selected'},online));
  await expectVisible(f);
});
test('already open: plain buttons under a compact User List title and active Online tab', async () => {
  const f = unmarked(fixture());
  const bar = f.drawer.querySelector('[role="tablist"]');
  bar.attrs={};
  bar.children[0].attrs={'aria-pressed':'false'};
  bar.children[1].attrs={'aria-pressed':'true'};
  bar.children[1].text='Online (3)';
  f.users.attrs={};
  f.users.parentElement.attrs={};
  await expectVisible(f);
});
test('already open: plain name rows in the associated Online list only', async () => {
  const f = fixture();
  for (const child of f.list.children) {child.attrs={role:'listitem'}; child.children[0].attrs={};}
  f.users.append(el('ul',{role:'log'},el('li',{},'Private text')));
  await expectVisible(f);
});
test('already open: a tab with no exposed state can be verified by its own visible selected pane', async () => {
  const f = unmarked(fixture());
  const online=f.drawer.querySelector('#users-trigger-online');
  online.attrs={role:'tab','aria-controls':f.users.id};
  f.users.attrs['data-state']='active';
  await expectVisible(f);
});
test('already open: outer All Users may lack a state when inner Online is positively identified', async () => {
  const f = fixture({room:true});
  const all = f.drawer.querySelector('#users-trigger-all');
  all.handle('click');
  f.clicks.length=0;
  all.attrs={role:'tab'};
  all.handle=()=>{throw new Error('should not click')};
  await expectVisible(f);
});
test('stale Online pane is ignored when Room Participants is explicitly active',async()=>{
  const f=fixture({room:true});
  f.drawer.querySelector('#users-content-all').hidden=false;
  f.drawer.querySelector('#users-content-all').attrs['data-state']='active';
  f.drawer.querySelector('#users-trigger-all').handle=()=>{};
  await rejected(f);
});
test('unrelated status controls and adjacent messages are never treated as an online roster', async()=>{
  const f=fixture({absent:true});
  f.win.document.body.append(el('div',{},el('button',{'aria-pressed':'true'},'Online'),el('ul',{role:'list'},row('Private data'))));
  await rejected(f);
});
test('does not use a visible favorite list if online state is unknown',async()=>{
  const f=unmarked(fixture({inactive:true,stuck:true}));
  f.drawer.querySelector('#users-trigger-online').attrs={role:'tab'};
  await rejected(f);
});

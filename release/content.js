// Called only from the consent button in the isolated extension world.
async function readOnlineRoster(alive) {
  'use strict';
  const fail = error => ({ success: false, error });
  const start = new URL(location.href);
  const currentHost = ['app.ovice.com', 'app.rc.ovice.com'].includes(start.hostname);
  const legacyHost = /^(?:[a-z0-9-]+\.)+ovice\.in$/.test(start.hostname);
  if (start.protocol !== 'https:' || start.port || start.username || start.password ||
      !(legacyHost || (currentHost && /^\/ws\/[^/]+/.test(start.pathname)))) {
    return fail('请在 ovice 空间页面中使用。');
  }

  const changed = '空间或用户列表已变化，请保持在线列表打开并重试。';
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const onPage = () => alive() && location.href === start.href;
  const listTitle = /^(?:user list|member list|ユーザーリスト|ユーザー一覧|メンバー一覧|成员列表|用户列表)(?:\s*[（(]?\d+[）)]?)?$/i;
  const panelSelector = '[data-drawer-content], [role="dialog"], aside, [data-testid="user-list" i], [data-testid="user-list-panel" i], [data-testid="userListPanel" i]';
  const controlSelector = '[role="tab"], [role="tablist"] button, [data-testid$="-tab" i]';
  const tabTypes = {
    all: {
      selector: '[id$="-trigger-all"], [aria-controls$="-content-all"], [data-testid="all-users-tab" i], [data-testid="allUsers-tab" i]',
      label: /^(?:all users?|所有用户|全部用户|すべてのユーザー)(?:\s*[（(]?\d+[）)]?)?$/i
    },
    online: {
      selector: '[id$="-trigger-online"], [aria-controls$="-content-online"], [data-testid="online-tab" i]',
      label: /^(?:online|在线|オンライン)(?:\s*[（(]?\d+[）)]?)?$/i
    }
  };

  function visible(el) {
    if (!el?.isConnected || el.closest('[hidden], [inert], [aria-hidden="true"], [data-state="inactive"][role="tabpanel"]')) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    return el.checkVisibility
      ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
      : getComputedStyle(el).visibility === 'visible';
  }

  function inView(el) {
    const r = el.getBoundingClientRect();
    return visible(el) && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  }

  function pickOne(nodes) {
    const options = new Set(nodes);
    if (options.size > 1) throw new Error('Ambiguous controls');
    return options.values().next().value;
  }

  async function waitFor(read) {
    for (let n = 0; n < 30 && onPage(); n++) {
      const val = read();
      if (val) return val;
      await sleep(100);
    }
    return null;
  }

  const excluded = 'nav, [role="menu"], [role="log"], [role="listbox"], [aria-hidden="true"], [data-testid*="chat" i]';
  const page = 'html,body,main,[role="main"],#root,#app';
  const memberRow = '[data-testid="user-list-item" i], [data-testid="member-list-item" i]';
  const buttonSelector = 'button, [role="button"], [role="tab"]';
  const titleSelector = 'h1,h2,h3,h4,h5,h6,[role="heading"],header,[class*="title" i],p,span';
  const otherView = /^(?:favorite[s]?|favourite[s]?|收藏|お気に入り|organization|组织|room participants?|房间成员|ルーム参加者)(?:\s*[（(]?\d+[）)]?)?$/i;
  const roomView = /^(?:room participants?|房间成员|ルーム参加者)/i;
  const clean = text => (text || '').replace(/[\u200b-\u200f\ufeff]/g, '').trim();
  const hasLabel = (el, pattern) => pattern.test(clean(el.getAttribute('aria-label'))) ||
    pattern.test(clean(el.innerText));
  const bounded = el => el && !el.matches(page) && !el.closest(excluded);
  const isPanel = el => bounded(el) && inView(el);
  function hasTitle(root) {
    return [...root.querySelectorAll(titleSelector)].some(el =>
      !el.closest(excluded + ',[role="list"],li,[role="listitem"],[role="tabpanel"],button') &&
      visible(el) && listTitle.test(clean(el.innerText)));
  }

  function controlFor(el) {
    // A test id on an icon/label and the enclosing button are one control.
    return el.closest('[role="tab"]') || el.closest(buttonSelector) || el;
  }
  function allowedControl(el) {
    if (!inView(el) || el.closest(excluded + ', ' + memberRow + ',[role="toolbar"] [role="menuitem"]')) return false;
    const li = el.closest('li, [role="listitem"]');
    return !li || el.matches('[role="tab"]') || !!li.closest('[role="tablist"]');
  }
  function matchesKind(el, kind) {
    const { selector, label } = tabTypes[kind];
    return el.matches(selector) || hasLabel(el,label);
  }
  function tab(panel, kind) {
    if (!panel) return null;
    const candidates = new Set();
    for (const el of panel.querySelectorAll(controlSelector + ',button,[role="button"]')) {
      const owner = controlFor(el);
      if (!panel.contains(owner) || !allowedControl(owner) || !visible(el)) continue;
      if (!matchesKind(el,kind) && !matchesKind(owner,kind)) continue;
      // Plain buttons are supported in older drawers, but not profile/status actions.
      if (!owner.matches(controlSelector) && !el.matches(controlSelector) &&
          !owner.matches('[aria-selected],[aria-pressed],[data-state],[aria-controls]') &&
          ![...owner.parentElement.querySelectorAll(buttonSelector)].some(x =>
            x !== owner && !x.closest(excluded) && hasLabel(x,otherView))) continue;
      candidates.add(owner);
    }
    return pickOne(candidates);
  }

  // Prefer a named drawer. Otherwise find the smallest local container that
  // joins a roster tab bar to its pane. Never fall back to the page body.
  function getPanel() {
    const panels = new Set();
    for (const bar of document.querySelectorAll('[role="tablist"][aria-label]')) {
      if (!listTitle.test(clean(bar.getAttribute('aria-label'))) || !inView(bar)) continue;
      const root = bar.closest(panelSelector);
      if (isPanel(root)) panels.add(root);
    }
    if (panels.size) return pickOne(panels);
    for (const root of document.querySelectorAll(panelSelector)) {
      if (!isPanel(root) || !root.querySelector(controlSelector + ',button,[role="button"]')) continue;
      if (listTitle.test(clean(root.getAttribute('aria-label'))) ||
          /^user-?list(?:-?panel)?$/i.test(root.getAttribute('data-testid') || '') || hasTitle(root)) panels.add(root);
    }
    if (panels.size) {
      return pickOne([...panels].filter(root => ![...panels].some(p => p !== root && root.contains(p))));
    }

    for (const el of document.querySelectorAll(controlSelector + ',button[aria-pressed],button[aria-selected],button[data-state],button[aria-current],button[class*="selected" i],button[class*="active" i]')) {
      const control = controlFor(el);
      if (!allowedControl(control) || !visible(el)) continue;
      const online = matchesKind(el,'online') || matchesKind(control,'online');
      if (!online && !matchesKind(el,'all') && !matchesKind(control,'all')) continue;
      const bar = control.closest('[role="tablist"]') || control.parentElement;
      if (!bounded(bar)) continue;
      const named = listTitle.test(clean(bar.getAttribute('aria-label')));
      const peer = [...bar.querySelectorAll(buttonSelector)].some(other =>
        other !== control && allowedControl(other) && hasLabel(other,otherView));
      const id = control.getAttribute('aria-controls');
      const linked = id && document.getElementById(id);
      const specific = control.matches(tabTypes[online ? 'online':'all'].selector);
      // A generic Online status selector is not a user-list tab.
      if (!named && !peer && !specific && !control.matches('[role="tab"]')) continue;
      for (let root = bar, i=0; bounded(root) && i<7; i++,root=root.parentElement) {
        if (!inView(root) || root.matches('[role="tablist"]')) continue;
        const linkedHere = linked && root.contains(linked) && linked.matches('[role="tabpanel"]');
        const evidence = named || (specific && (peer || linkedHere)) || (peer && linkedHere) ||
          ((peer || specific || linkedHere) && hasTitle(root));
        if (!evidence) continue;
        if (linkedHere || (!online && peer) ||
            root.querySelector(memberRow + ',[data-testid="online-list" i],[role="list"],ul,[role="tabpanel"],[class*="avatar" i]')) {
          panels.add(root);
          break;
        }
      }
    }
    return pickOne([...panels].filter(root => ![...panels].some(p => p !== root && p.contains(root))));
  }

  function getOpener() {
    const candidates = [];
    for (const el of document.querySelectorAll('[data-testid="userList" i], [data-testid="user-list" i], [data-testid="user-list-button" i], [data-testid="userListButton" i], button[aria-label], [role="button"][aria-label], button[title]')) {
      if (!inView(el) || el.closest(excluded + ', ' + memberRow)) continue;
      if (!/^user-?list(?:-?button)?$/i.test(el.getAttribute('data-testid') || '') &&
          !listTitle.test(clean(el.getAttribute('aria-label'))) && !listTitle.test(clean(el.getAttribute('title')))) continue;
      const button = el.closest('button, [role="button"]');
      if (button && inView(button) && !button.matches('[aria-expanded="true"], [aria-pressed="true"]')) candidates.push(button);
    }
    return pickOne(candidates);
  }

  // Keep "unknown" distinct from an explicit negative selection.
  function state(control) {
    let node = control;
    for (let i=0; node && i<3; i++,node=node.parentElement) {
      if (i && node.matches('[role="tablist"],[role="tabpanel"],' + panelSelector + ',' + page)) break;
      if (i && node.querySelectorAll(buttonSelector).length > 1) break;
      for (const key of ['aria-selected','aria-pressed']) {
        const value = node.getAttribute(key);
        if (value === 'true' || value === 'false') return value === 'true';
      }
      if (node.matches('[aria-current="true"],[aria-current="page"],[data-selected="true"],[data-active="true"]')) return true;
      const value = node.getAttribute('data-state');
      if (value === 'active' || value === 'inactive') return value === 'active';
      if ([...node.classList].some(name => /(^|-)(selected|active|current)$/i.test(name))) return true;
    }
    return null;
  }
  function selected(control) {
    if (!control) return false;
    const explicit = state(control);
    if (explicit !== null) return explicit;
    const id = control.getAttribute('aria-controls');
    const pane = id && document.getElementById(id);
    return !!pane && pane.matches('[role="tabpanel"]') && visible(pane) &&
      (pane.getAttribute('data-state') === 'active' ||
       (control.id && pane.getAttribute('aria-labelledby') === control.id));
  }
  function conflicting(panel, pattern) {
    return [...panel.querySelectorAll(controlSelector + ',button[aria-pressed],button[aria-selected]')].some(el =>
      allowedControl(el) && hasLabel(el,pattern) && selected(controlFor(el)));
  }
  function needsAll(panel, all) {
    if (conflicting(panel,roomView)) return true;
    return !!all && !selected(all) && (state(all) === false || !selected(tab(panel,'online')));
  }

  // Radix UI uses mousedown to select a tab. Never send keyboard events or
  // dispatch clicks to an arbitrary matching text node or account action.
  function activate(el) {
    if (!onPage() || !inView(el) || el.closest('a[href], form, [disabled], [aria-disabled="true"]')) return false;
    const opts = { bubbles: true, cancelable: true, view: window, button: 0, buttons: 1 };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    if (el.isConnected && onPage()) {
      el.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 }));
      el.click();
    }
    return true;
  }

  async function selectTab(kind, control) {
    if (selected(control)) return true;
    if (!activate(control)) return false;
    if (!await waitFor(() => selected(tab(getPanel(), kind)))) return false;
    await sleep(160);
    return true;
  }

  function onlineScope() {
    const panel = getPanel();
    if (!panel || needsAll(panel,tab(panel,'all')) || conflicting(panel,otherView)) return null;
    const online = tab(panel,'online');
    if (!selected(online)) return null;
    const id = online.getAttribute('aria-controls');
    if (id) {
      const section = document.getElementById(id);
      if (!section || !panel.contains(section) || section.contains(online) || !visible(section) ||
          section.closest(excluded) || section.matches('[data-state="inactive"]')) return null;
      const owner = section.getAttribute('aria-labelledby');
      if (owner && online.id && !owner.split(/\s+/).includes(online.id)) return null;
      return section;
    }
    const sections = [...panel.querySelectorAll('[role="tabpanel"]')].filter(visible);
    const linked = sections.filter(s => s.id.endsWith('-content-online') ||
      (online.id && s.getAttribute('aria-labelledby') === online.id));
    if (linked.length) return pickOne(linked);
    if (sections.some(s => !s.contains(online))) return null;
    const enclosing = online.closest('[role="tabpanel"]');
    return enclosing && panel.contains(enclosing) ? enclosing : panel;
  }

  function rows(scope) {
    const usable = el => visible(el) && !el.closest(excluded + ', [role="tablist"], [role="tabpanel"][data-state="inactive"]');
    const direct = [...scope.querySelectorAll(memberRow)].filter(usable);
    if (direct.length) return direct;

    // Only use generic row and avatar selectors within the online tab's own
    // section or a dedicated user list, never the whole drawer.
    if (!scope.matches('[role="tabpanel"], [data-testid="online-list" i], [data-testid="user-list" i]') &&
        !scope.id.endsWith('-content-online')) {
      const list = pickOne([...scope.querySelectorAll('[data-testid="online-list" i], [data-testid="user-list" i]')].filter(usable));
      const lists = list ? [list] : [...scope.querySelectorAll('ul, [role="list"]')].filter(el =>
        usable(el) && !el.closest('li,[role="listitem"]') && el.querySelector('li,[role="listitem"]'));
      if (lists.length !== 1) return [];
      scope = lists[0];
    }

    // Fall back to structured member rows. Avoid traversing unrelated lists
    // in the app shell and avoid section labels in the selected panel.
    const candidates = [...scope.querySelectorAll('[role="listitem"], li, .MuiListItem-root')].filter(el =>
      usable(el) && !el.querySelector('li,[role="listitem"]') && (el.closest('ul,[role="list"]') || el.closest('[data-testid="online-list" i], [data-testid="user-list" i], [class*="userList" i]') ||
        el.querySelector('img[alt], [class*="avatar" i], .MuiListItemText-primary, [class*="name" i], [data-testid="user-name"]'))
    );
    if (candidates.length) return candidates;

    const found = new Set();
    for (const avatar of scope.querySelectorAll('img[alt], [class*="avatar" i]')) {
      if (!usable(avatar)) continue;
      const width = avatar.getBoundingClientRect().width;
      if (width < 18 || width > 120) continue;
      let row = avatar.parentElement;
      for (let i = 0; i < 6 && row && row !== scope; i++, row = row.parentElement) {
        if (row.getBoundingClientRect().height > 120) break;
        if (row.matches('[class*="avatar" i]') || !row.innerText.trim()) continue;
        found.add(row);
        break;
      }
    }
    return [...found];
  }

  const sectionHeader = /^(?:presenting|other participants|participants|online|offline|away|busy|in a room|room participants|all users|在线|离线|离开|忙碌|房间成员|所有用户|オンライン|オフライン)(?:\s*[（(]?\d+[）)]?)?$/i;
  function displayName(row) {
    const label = [...row.querySelectorAll('[data-testid="user-name"], .MuiListItemText-primary, [class*="name" i]')].find(visible);
    const alt = row.querySelector('img[alt]')?.getAttribute('alt')?.trim() || '';
    const text = label?.innerText?.trim() ||
      (alt && !/avatar|icon|logo|image|https?:|\.(png|webp|jpe?g|svg)$/i.test(alt) ? alt : row.innerText.trim());
    const name = text.split(/[\r\n]/)[0].trim();
    return name && !sectionHeader.test(name) ? name : null;
  }

  function scrollParent(row, panel) {
    for (let el = row.parentElement; el && panel.contains(el); el = el.parentElement) {
      if (el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1 &&
          /^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY)) return el;
    }
    return null;
  }

  async function collect(scope, first) {
    const names = new Set();
    const list = scrollParent(first, getPanel());
    const originalTop = list?.scrollTop;
    try {
      if (list) list.scrollTop = 0;
      let bottomSeen = false;
      for (let step = 0; step < 160; step++) {
        if (list) await sleep(135);
        if (!onPage() || onlineScope() !== scope || (list && !list.isConnected)) return fail(changed);
        const items = rows(scope);
        if (!items.length) return fail(changed);
        for (const item of items) {
          const name = displayName(item);
          if (name) names.add(name);
        }
        if (list) {
          const atBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
          if (!atBottom || !bottomSeen) {
            bottomSeen = atBottom;
            list.scrollTop += Math.max(1, Math.floor(list.clientHeight * 0.8));
            continue;
          }
        }
        return names.size ? { success: true, names: [...names] } : fail('未找到可识别的显示名，请检查在线列表。');
      }
      return fail('未能读完整个在线列表，请检查页面后重试。');
    } finally {
      if (list?.isConnected && onPage()) list.scrollTop = originalTop;
    }
  }

  let stage = 'P1';
  const error = (code, text) => fail(onPage() ? '[' + code + '] ' + text : changed);
  try {
    let panel = getPanel();
    if (!panel) {
      const opener = getOpener();
      if (!opener || !activate(opener)) return error('P1','未识别到用户列表。若已展开，请保留列表并反馈此代码。');
      panel = await waitFor(getPanel);
    }
    if (!panel) return error('P2','已点击用户列表，但没识别到展开的面板。');
    stage = 'T1';
    const initial = await waitFor(() => tab(getPanel(), 'all') || tab(getPanel(), 'online'));
    if (!initial) return error(stage,'已找到用户列表，没识别到成员标签。');
    panel = getPanel();
    if (!panel) return fail(changed);
    const all = tab(panel, 'all');
    stage = 'T2';
    if (needsAll(panel,all) && (!all || !await selectTab('all',all))) {
      return error(stage,'未能确认已切到所有用户（All Users）。');
    }
    stage = 'T3';
    const online = await waitFor(() => tab(getPanel(),'online'));
    if (!online) return error(stage,'未识别到在线（Online）标签。');
    stage = 'T4';
    if (!await selectTab('online',online)) return error(stage,'找到了 Online，但未能确认它已选中。');
    stage = 'L1';
    const result = await waitFor(() => {
      const scope = onlineScope();
      const first = scope && rows(scope)[0];
      return first ? { scope, first } : null;
    });
    if (!result) return onlineScope()
      ? error('L2','已找到在线列表，未识别到成员行。请确认列表非空。')
      : error(stage,'Online 已选中，但未能确定对应的名单区域。');
    stage = 'L3';
    return await collect(result.scope,result.first);
  } catch (reason) {
    return error(stage, reason?.message === 'Ambiguous controls'
      ? '检测到多个候选面板或控件，无法确定唯一的在线名单。'
      : '读取中断，请反馈此代码，无需提供成员名单。');
  }
}

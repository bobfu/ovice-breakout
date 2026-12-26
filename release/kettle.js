(() => {
  'use strict';
  // Installation, a toolbar click and document_idle can race in one isolated world.
  if (globalThis.breakoutKettle?.runtime === chrome.runtime) return;
  const key = 'kettlePosition';
  // One preference per local Chrome profile. Never key it by URL or user.
  const valid = p => p && [p.x, p.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
  const clamp = n => Math.max(0, Math.min(1, n));
  let pref = null;
  let touched = false;
  let drag = null;
  let suppressClick = false;
  const host = document.createElement('div');
  const root = host.attachShadow({mode:'closed'});
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host { all:initial!important; position:fixed!important; display:block!important;
      width:48px!important; height:58px!important; z-index:2147483646!important;
      left:var(--kettle-x,72vw)!important; top:var(--kettle-y,20vh)!important }
    button { width:48px; height:58px; display:grid; place-content:center; padding:0;
      background:none; border:0; border-radius:12px; cursor:pointer; touch-action:none;
      user-select:none; -webkit-user-select:none; outline-offset:1px }
    button:focus-visible { outline:2px solid #407933; background:#ffffffb8 }
    button:active { cursor:grabbing }
    span { display:block; width:23px; height:57px; overflow:hidden; pointer-events:none }
    img { display:block; width:207px; height:57px; max-width:none; image-rendering:pixelated }
    /* Eighth tile has the tallest steam. Animated modes still start at tile one. */
    button[data-mode=idle] img { transform:translateX(-161px) }
    @keyframes steam { to { transform:translateX(-100%) } }
    @keyframes hop { 0%,68%,100%{transform:translateY(0)} 33%{transform:translateY(-9px) rotate(-3deg)} 61%{transform:scale(1.04,.96)} }
    button[data-mode=due]::before {content:'';position:absolute;right:3px;top:9px;width:7px;height:7px;background:#e68a2c;border:1px solid white;border-radius:50%}
    @media (prefers-reduced-motion:no-preference) {
      button:not([data-mode=idle]) img {animation:steam 1.08s steps(9,end) infinite}
      button[data-mode=soon] img {animation-duration:.54s}
      button[data-mode=due] span {animation:hop 1.16s infinite;transform-origin:center bottom}
    }
    button { filter:drop-shadow(0 0 1px #fffe) drop-shadow(0 2px 1px #0004) }
    button::after { content:''; position:absolute; left:9px; bottom:0; width:30px; height:4px;
      background:#171d1a33; border-radius:50%; z-index:-1 }
    @media (prefers-reduced-motion:no-preference) {
      span { transition:transform .14s ease-out }
      button:hover span, button:focus-visible span { transform:translateY(-3px) }
      button:active span { transform:none }
    }
  `);
  root.adoptedStyleSheets = [sheet];
  const button = document.createElement('button');
  button.type = 'button';
  button.title = 'ovice breakout · 点击分组，拖动摆放';
  button.setAttribute('aria-label','ovice breakout 随机分组');
  button.setAttribute('aria-haspopup','dialog');
  const expanded = value => button.setAttribute('aria-expanded',String(value));
  expanded(false);
  function setMode(mode, hint) {
    if (button.dataset.mode !== mode) button.dataset.mode=mode;
    button.title=hint || 'ovice breakout · 点击分组，拖动摆放';
  }
  setMode('idle');
  const crop = document.createElement('span');
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  crop.append(img);
  button.append(crop);
  root.append(button);
  const margins = 8;
  function range() {
    return [Math.max(1,innerWidth-48-2*margins),Math.max(1,innerHeight-58-2*margins)];
  }
  function chatTitle(el) {
    if (/^(chat|聊天|チャット)$/i.test(el.textContent.trim())) return true;
    // Room names replace "Chat". Recognize the drawer by its native controls.
    for (let p=el.parentElement;p && p!==document.body;p=p.parentElement) {
      if (p.matches('main,[role="main"],#root,#app')) break;
      if (p.querySelector('[role="tablist"] [role="tab"]') &&
          p.querySelector('[data-testid="mention-list-button"],button[data-testid="send-button"]')) return true;
      if (p.matches('[data-drawer-content],aside,[role="dialog"]')) break;
    }
    return false;
  }
  function place() {
    if (!host.isConnected) return;
    const [w,h] = range();
    // Anchor the default beside the title, even as the drawer resizes.
    // A saved or dragged position always wins.
    let x = pref ? pref.x*w : Math.max(w*.54,w-235);
    let y = pref ? pref.y*h : Math.min(h,56);
    if (!pref && !drag) {
      const heading = [...document.querySelectorAll('h5,[role="heading"][aria-level="5"],[data-drawer-content] h2')].find(el=>{
        const r = el.getBoundingClientRect();
        return r.width && r.height && r.left>innerWidth*.4 && r.top<145 && r.top>=0 &&
          chatTitle(el);
      });
      if (heading) {
        const bounds = heading.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(heading);
        const title = range.getBoundingClientRect();
        const after = (title.width ? title.right : bounds.right)+6-margins;
        // Leave room for the drawer menu when there is a long room name.
        const before = (heading.closest('aside,[data-drawer-content]')?.getBoundingClientRect().left ?? bounds.left-64)-60-margins;
        x = Math.min(w,Math.max(0,after<=w-56?after:before));
        y = Math.min(h, Math.max(0,bounds.top+bounds.height/2+1-29-margins));
      }
    }
    host.style.setProperty('--kettle-x', Math.round(margins+x)+'px');
    host.style.setProperty('--kettle-y', Math.round(margins+y)+'px');
  }
  function save(p) {
    touched = true;
    pref = p;
    place();
    chrome.storage.local.set({[key]:pref}, () => {
      if (chrome.runtime.lastError) button.title = '位置仅在本页有效 · 点击分组';
    });
  }
  chrome.storage.local.get(key, data => {
    if (!chrome.runtime.lastError && !touched && valid(data?.[key])) {
      pref = data[key];
      if (!drag) place();
    }
  });
  chrome.storage.onChanged.addListener((changes,area) => {
    if (area !== 'local' || !changes[key] || drag) return;
    touched = true;
    const p = changes[key].newValue;
    pref = valid(p) ? p : null;
    place();
  });
  for (const type of ['pointerdown','pointerup','pointermove','mousedown','mouseup','click','dblclick','keydown','keyup','keypress']) {
    root.addEventListener(type, e => e.stopPropagation());
  }
  button.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    suppressClick = false;
    const r = host.getBoundingClientRect();
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, left:r.left, top:r.top, start:pref };
    button.setPointerCapture(e.pointerId);
  });
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!suppressClick && Math.hypot(dx,dy) < 5) return;
    suppressClick = true;
    const [w,h] = range();
    pref = { x:clamp((drag.left + dx - margins)/w), y:clamp((drag.top + dy - margins)/h) };
    place();
  }
  button.addEventListener('pointermove',move);
  button.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    move(e);
    drag = null;
    if (suppressClick) save(pref);
  });
  function cancel() {
    if (!drag) return;
    pref = drag.start;
    drag = null;
    suppressClick = true;
    place();
  }
  button.addEventListener('pointercancel',cancel);
  button.addEventListener('lostpointercapture',cancel);
  button.addEventListener('click', e => {
    if (!suppressClick || !e.detail) toggleBreakout();
    suppressClick = false;
  });
  button.addEventListener('keydown', e => {
    if (e.key === 'Escape') { cancel(); if (button.getAttribute('aria-expanded')==='true') globalThis.oviceBreakoutPanel?.toggle(); return; }
    if (e.key === 'Home') { e.preventDefault(); save(null); return; }
    const step = e.shiftKey ? 32 : 8;
    const dx = Number(e.key==='ArrowRight') - Number(e.key==='ArrowLeft');
    const dy = Number(e.key==='ArrowDown') - Number(e.key==='ArrowUp');
    if (!dx && !dy) return;
    e.preventDefault();
    const r = host.getBoundingClientRect(), [w,h] = range();
    save({x:clamp((r.left-margins+dx*step)/w),y:clamp((r.top-margins+dy*step)/h)});
  });
  function sync() {
    if (!chrome.runtime?.id || !isWorkspace(location.href)) {
      cancel();
      host.remove();
      globalThis.oviceBreakoutPanel?.close();
      return;
    }
    if (!host.isConnected) {
      if (!img.hasAttribute('src')) img.src = chrome.runtime.getURL('steam.png');
      document.documentElement.append(host);
      place();
    } else if (!pref && !drag && !document.hidden) place();
    if (globalThis.oviceBreakoutPanel && !globalThis.oviceBreakoutPanel.alive()) globalThis.oviceBreakoutPanel.close();
  }
  globalThis.breakoutKettle = {expanded, setMode, runtime:chrome.runtime};
  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (sender.id === chrome.runtime.id && msg?.type === 'toggle-breakout') respond(toggleBreakout());
  });
  window.addEventListener('resize', place);
  window.addEventListener('pageshow', sync);
  window.addEventListener('popstate', sync);
  // SPA navigation can enter or exit /ws/ without loading another document.
  const timer = setInterval(() => {
    sync();
    if (!chrome.runtime?.id) clearInterval(timer);
  }, 800);
  sync();
})();

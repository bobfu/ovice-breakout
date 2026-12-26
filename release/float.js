function toggleBreakout() {
  'use strict';
  const startURL = location.href;
  if (!isWorkspace(startURL)) return false;
  const old = globalThis.oviceBreakoutPanel;
  if (old) {
    if (old.alive()) { old.toggle(); return true; }
    old.close();
  }

  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  createBreakoutLayout(root);
  const title = root.getElementById('heading');

  const controller = new AbortController();
  const { signal } = controller;
  let manual = null;
  let drag = null;
  let initialHeight;
  let timer;
  // A room/position change in the same space should not end the active timer.
  // Roster reads and DM confirmations still require the exact URL they started on.
  const space = url => url.origin + (url.pathname.match(/^\/ws\/[^/]+/)?.[0] || '');
  const startSpace = space(new URL(startURL));
  const alive = () => !signal.aborted && host.isConnected && isWorkspace(location.href) &&
    space(new URL(location.href)) === startSpace;

  function close() {
    if (signal.aborted) return;
    controller.abort();
    observer.disconnect();
    clearInterval(timer);
    globalThis.breakoutKettle?.setMode('idle');
    host.remove();
    delete globalThis.oviceBreakoutPanel;
    globalThis.breakoutKettle?.expanded(false);
  }

  function toggle() {
    if (!alive()) return close();
    const hiding = !host.hasAttribute('data-collapsed');
    host.toggleAttribute('data-collapsed', hiding);
    globalThis.breakoutKettle?.expanded(!hiding);
    if (!hiding) position();
  }

  // Keep the title stationary when results expand, unless the lower edge would clip.
  function position() {
    if (!alive()) return close();
    if (host.hasAttribute('data-collapsed')) return;
    const width = host.offsetWidth;
    const height = host.offsetHeight;
    initialHeight ??= height;
    const margin = 12;
    const center = (innerWidth - width) / 2;
    let right = innerWidth;
    if (!manual) {
      // Only use drawer geometry. Never inspect names or chat text for placement.
      for (const el of document.querySelectorAll('aside,[data-drawer-content],[data-testid="user-list-panel" i],[data-testid="chat-panel" i]')) {
        const r = el.getBoundingClientRect();
        if (r.height > innerHeight * .35 && r.right >= innerWidth - 90 && r.left > 0 &&
            r.width > 100 && getComputedStyle(el).visibility === 'visible') right = Math.min(right, r.left);
      }
    }
    const x = manual?.x ?? Math.min(center, right - width - margin);
    const y = manual?.y ?? (innerHeight * .4 - initialHeight / 2);
    const clamp = (v, max) => Math.max(margin, Math.min(Math.round(v), max - margin));
    host.style.setProperty('--ovice-panel-x', clamp(x, innerWidth - width) + 'px');
    host.style.setProperty('--ovice-panel-y', clamp(y, innerHeight - height) + 'px');
  }

  title.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest('button,#transport')) return;
    const rect = host.getBoundingClientRect();
    drag = { id: e.pointerId, dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    title.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  title.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    manual = { x: e.clientX - drag.dx, y: e.clientY - drag.dy };
    position();
  });
  title.addEventListener('lostpointercapture', () => { drag = null; });
  root.getElementById('closePanel').addEventListener('click', toggle);
  for (const name of ['keydown','keyup','keypress','pointerdown','pointerup','mousedown','mouseup','click','wheel']) {
    root.addEventListener(name, e => {
      e.stopPropagation();
      if (name === 'keydown' && e.key === 'Escape' && !e.isComposing) toggle();
    });
  }
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing && !host.hasAttribute('data-collapsed') && document.activeElement === document.body) toggle();
  }, { signal });
  window.addEventListener('pagehide', close, { signal });
  window.addEventListener('resize', position, { signal });
  const observer = new ResizeObserver(position);
  const panel = { alive, close, toggle, signal, publish: prepareBreakoutChat, read: () => alive() ? readOnlineRoster(alive) : null };
  document.documentElement.append(host);
  bindBreakout(root, panel);
  globalThis.oviceBreakoutPanel = panel;
  globalThis.breakoutKettle?.expanded(true);
  position();
  observer.observe(host);
  // Detect client-side space changes and asynchronously opened or closed drawers.
  timer = setInterval(position, 500);
  return true;
}

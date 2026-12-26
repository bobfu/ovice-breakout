// Minimal DOM for the roster tests. Supports only simple selector paths and
// attribute tests used by content.js. It does not implement a layout engine.
'use strict';
const assert = require('node:assert/strict');

function simple(el, sel) {
  let ok = true;
  const rest = sel.replace(/\[([\w-]+)(?:([*^$~]?=)(?:"([^"]*)"|'([^']*)'|([\w-]+))(?:\s+(i))?)?\]/g,
    (_, key, op, d, s, bare, insensitive) => {
      let value = el.getAttribute(key);
      let expected = d ?? s ?? bare;
      if (value == null) ok = false;
      else if (op) {
        if (insensitive) {
          value = value.toLowerCase();
          expected = expected.toLowerCase();
        }
        ok &&= op === '=' ? value === expected
          : op === '*=' ? value.includes(expected)
          : op === '^=' ? value.startsWith(expected)
          : op === '$=' ? value.endsWith(expected)
          : value.split(/\s+/).includes(expected);
      }
      return '';
    }).replace(/([.#])([\w-]+)/g, (_, prefix, name) => {
      ok &&= prefix === '#' ? el.id === name : el.classList.includes(name);
      return '';
    });
  assert.match(rest, /^(?:[\w-]+|\*)?$/, 'Unsupported selector: ' + sel);
  return ok && (!rest || rest === '*' || rest.toUpperCase() === el.tagName);
}

function matchesPath(el, path) {
  const tokens = path.trim().match(/(?:\[[^\]]*\]|[^\s[>])+|>/g);
  if (!simple(el, tokens.pop())) return false;
  while (tokens.length) {
    const direct = tokens.at(-1) === '>';
    if (direct) tokens.pop();
    const ancestor = tokens.pop();
    el = el.parentElement;
    if (!direct) while (el && !simple(el, ancestor)) el = el.parentElement;
    if (!el || !simple(el, ancestor)) return false;
  }
  return true;
}

class Element {
  constructor(tag, attrs = {}, ...children) {
    this.tagName = tag.toUpperCase();
    this.attrs = {...attrs};
    this.children = [];
    this.parentElement = null;
    this.text = '';
    this.scrollTop = 0;
    this.clientHeight = this.scrollHeight = 160;
    this.hidden = Object.hasOwn(attrs, 'hidden');
    for (const child of children) {
      if (typeof child === 'string') this.text += child;
      else this.append(child);
    }
  }
  append(child) { child.parentElement = this; this.children.push(child); }
  get id() { return this.attrs.id || ''; }
  get classList() { return (this.attrs.class || '').split(/\s+/); }
  get isConnected() { return !!this.closest('html'); }
  get innerText() { return this.text + this.children.filter(c => !c.hidden).map(c => c.innerText).join('\n'); }
  get textContent() { return this.text + this.children.map(c => c.textContent).join(''); }
  getAttribute(name) { return this.attrs[name] ?? null; }
  hasAttribute(name) { return this.getAttribute(name) != null; }
  getBoundingClientRect() {
    return this.hidden || this.parentElement?.getBoundingClientRect().height === 0
      ? { width: 0, height: 0 } : { width: 96, height: 32, top: 10, left: 10, right: 106, bottom: 42 };
  }
  getClientRects() { return this.getBoundingClientRect().width ? [this.getBoundingClientRect()] : []; }
  matches(sel) { return sel.split(',').some(s => matchesPath(this, s)); }
  closest(sel) { return this.matches(sel) ? this : this.parentElement?.closest(sel) ?? null; }
  contains(node) { return this === node || this.children.some(c => c.contains(node)); }
  querySelectorAll(sel) {
    return this.children.flatMap(c => [...(c.matches(sel) ? [c] : []), ...c.querySelectorAll(sel)]);
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  focus() {}
  dispatchEvent(event) { this.handle?.(event.type); return true; }
  click() { this.handle?.('click'); }
}

function el(...args) { return new Element(...args); }
function dom(body, href, events) {
  const document = el('html', {}, body);
  document.body = body;
  document.documentElement = document;
  document.getElementById = id => document.querySelector('[id="' + id + '"]');
  const location = new URL(href);
  document.location = location;
  document.URL = href;
  const watch = api => () => { events.push(api); };
  const sink = api => new Proxy({}, { get: (_, key) => watch(api + '.' + String(key)) });
  let now = 0;
  const win = {
    document, location, URL, innerWidth: 1280, innerHeight: 800, CSS: { escape: String }, Element, HTMLElement: Element,
    Event, PointerEvent: Event, MouseEvent: Event,
    console: sink('console'), localStorage: sink('localStorage'), sessionStorage: sink('sessionStorage'),
    fetch: watch('fetch'), navigator: { sendBeacon: watch('sendBeacon') },
    setTimeout(fn, delay) { now += Math.max(delay || 0, 1); return setImmediate(fn); },
    requestAnimationFrame(fn) { now += 16; return setImmediate(() => fn(now)); },
    clearTimeout: clearImmediate, Date: class extends Date { static now() { return now; } },
    performance: { now: () => now },
    getComputedStyle: e => ({
      display: e.hidden ? 'none' : 'block', opacity: '1', visibility: 'visible',
      overflowY: e.scrollHeight > e.clientHeight ? 'auto' : 'visible'
    })
  };
  win.window = win.self = win.top = win;
  return win;
}

module.exports = { el, dom };

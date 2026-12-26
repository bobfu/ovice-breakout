'use strict';

// Prepare a draft in ovice's own editor. The explicit shortcut and regular confirmation share the same verified sender.
async function prepareBreakoutChat(text, alive, updatePreview, signal, manual) {
  const url = location.href;
  const current = () => alive() && location.href === url && isWorkspace(url);
  const stop = (stage, hint) => { throw new Error('[' + stage + '] ' + hint); };
  const check = () => { if (!current()) stop('C0','空间或结果已变化。'); };
  const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
  async function wait(fn, attempts=25) {
    for (let n=0;n<attempts;n++) {
      check();
      const result = fn();
      if (result) return result;
      await sleep(80);
    }
    return null;
  }
  const clean = s => (s || '').replace(/[\u200b\ufeff]/g,'').replace(/\u00a0/g,' ').replace(/\r/g,'').trim();
  const visible = el => {
    if (!el?.isConnected || el.closest('[hidden],[inert],[aria-hidden="true"],[role="log"],[data-state="inactive"][role="tabpanel"]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 &&
      r.left < innerWidth && getComputedStyle(el).visibility === 'visible';
  };
  const all = (where,selector) => [...where.querySelectorAll(selector)].filter(visible);
  const only = a => a.length===1 ? a[0] : null;
  const label = el => clean(el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText);
  const allowed = el => visible(el) && !el.closest('a, [disabled], [aria-disabled="true"], [role="log"],li,[role="listitem"]');
  const openTab = /^(?:open\s*space|开放空间|オープンスペース)$/i;
  const dmTab = /^(?:DM|Direct Messages?|私信|私聊|直接消息|ダイレクトメッセージ)$/i;
  // ovice appends unread badges, e.g. DM 7 or Openspace (2).
  const tabName = tab => label(tab).replace(/\s*(?:[（(]?\s*\d+\+?\s*[）)]?)$/,'').trim();
  function channel() {
    const tabs = all(document,'[role="tablist"]').filter(list => {
      const labels = all(list,'[role="tab"]').map(tabName);
      return labels.some(s=>openTab.test(s)) && labels.some(s=>dmTab.test(s)) &&
        labels.some(s=>/^(Room|房间|会议室|ルーム|会議室)$/i.test(s));
    });
    const list = only(tabs);
    if (!list) return null;
    const tab = only(all(list,'[role="tab"]').filter(t=>dmTab.test(tabName(t))));
    if (!tab) return null;
    for (let parent=list.parentElement;parent && parent!==document.body;parent=parent.parentElement) {
      // In a room the Chat heading becomes the room's arbitrary display name.
      // Require the native tab trio plus a local heading and composer controls.
      if (parent.matches('main,[role="main"],#root,#app')) break;
      const headings = all(parent,'h1,h2,h3,h4,h5,h6,[role="heading"]').filter(t=>
        !t.closest('[role="tabpanel"],[role="list"],[role="log"],[contenteditable]') &&
        t.getBoundingClientRect().top < list.getBoundingClientRect().top);
      const title = only(headings.filter(t=>/^(Chat|聊天|チャット)$/i.test(label(t)))) ||
        only(headings.filter(t=>t.matches('h5,[aria-level="5"]') && label(t)));
      if (title) {
        const plain = /^(Chat|聊天|チャット)$/i.test(label(title));
        const controls = all(parent,'[data-testid="mention-list-button"],button[data-testid="send-button"]');
        if (plain || controls.some(b=>!b.closest('[role="list"],li,[contenteditable]') &&
            b.getBoundingClientRect().top>list.getBoundingClientRect().bottom)) {
          return {parent,tab,title:label(title)};
        }
      }
      if (parent.matches('[data-drawer-content],aside,[role="dialog"]')) break;
    }
    return null;
  }
  function opener() {
    const buttons = all(document,'button,[role="button"]').filter(b => allowed(b) &&
      !b.closest('form,[role="dialog"],aside,[data-drawer-content],[role="list"],[role="menu"]') &&
      b.getBoundingClientRect().top < 115);
    const named = buttons.filter(b=> /^(chat|open chat|聊天|打开聊天|チャット)$/i.test(label(b)) ||
      b.matches('[data-testid="chat-button" i],[data-testid="chat-toggle" i]') ||
      b.querySelector('[data-testid="ChatBubbleOutlineIcon"],[data-testid="ChatOutlinedIcon"]'));
    if (named.length) return only(named);
    // The current ovice toolbar ends in an unlabeled pressed-state speech bubble.
    const menu = buttons.find(b=>/^Menu Button$/i.test(label(b)));
    if (!menu) return null;
    const mr = menu.getBoundingClientRect();
    const row = buttons.filter(b=>{
      const r=b.getBoundingClientRect();
      return Math.abs((r.y+r.height/2)-(mr.y+mr.height/2))<12 && r.x>innerWidth*.7;
    }).sort((a,b)=>a.getBoundingClientRect().x-b.getBoundingClientRect().x);
    const last = row.at(-1);
    return row.length>=3 && last.matches('[aria-pressed="false"]') && /^\d*$/.test(label(last)) &&
      last.getBoundingClientRect().right>innerWidth-90 && last.querySelector('svg') ? last : null;
  }
  const active = t => t.matches('[aria-selected="true"]:not([data-state="inactive"]),[data-state="active"]:not([aria-selected="false"])');
  function selectedDM(tab) {
    if (!tab?.isConnected || !active(tab) || !dmTab.test(tabName(tab))) return false;
    const list=tab.closest('[role="tablist"]');
    return !!list && ![...list.querySelectorAll('[role="tab"]')].some(t=>t!==tab && active(t));
  }
  let context;
  function editor() {
    const ch = channel();
    if (!ch || !selectedDM(ch.tab) || (context && context!==ch.title)) return null;
    const editors=all(ch.parent,'[contenteditable="true"],[contenteditable="plaintext-only"]').filter(e=>
      (!e.closest('[role="tabpanel"]') || !ch.tab.getAttribute('aria-controls') ||
        e.closest('[role="tabpanel"]').id===ch.tab.getAttribute('aria-controls')) &&
      !e.closest('[role="list"],li,[aria-disabled="true"],[aria-readonly="true"]') &&
      !e.parentElement.closest('[contenteditable="true"]') && e.getBoundingClientRect().top>ch.tab.getBoundingClientRect().bottom);
    return only(editors);
  }
  function insert(value) {
    check();
    if (editor()!==field || document.activeElement!==field || !field.contains(document.getSelection()?.anchorNode)) {
      stop('C4','聊天输入框已切换，请查看草稿。');
    }
    if (!document.execCommand('insertText',false,value)) stop('C4','无法填入文字，请检查草稿后手动复制。');
  }
  function end() {
    field.focus({preventScroll:true});
    const selection = document.getSelection();
    const range = document.createRange();
    range.selectNodeContents(field);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  let choseSystemAll = false;
  const hasExtras = () => !!field.querySelector('img,video,audio,[data-attachment],iframe,object') ||
    [...shell.querySelectorAll('input[type="file"]')].some(i=>i.files?.length);
  const empty = () => !clean(field.innerText) && !field.querySelector('a,[contenteditable="false"],[data-mention-id],[data-mention-type]') && !hasExtras();
  const choiceSelector = 'button[aria-label="mention-all-all"],[role="button"][aria-label="mention-all-all"]';
  const choice = () => only(all(document,choiceSelector));
  const blocked = b => !b || b.matches(':disabled') || b.closest('[disabled],[aria-disabled="true"],[inert],[role="log"]');
  function picker() {
    const option = choice();
    if (blocked(option)) return null;
    // The @ picker can be rendered in a portal. Never click an unrelated dialog's OK.
    for (let box=option.parentElement; box && box!==document.body && box!==shell; box=box.parentElement) {
      if (box.contains(field)) break;
      const ok = only(all(box,'button,[role="button"]').filter(b=>/^(ok|确定|確認|确认|完成|決定)$/i.test(label(b))));
      if (ok && !blocked(ok)) return {option,ok,box};
      if (box.matches('[role="dialog"],[role="menu"]')) break;
    }
    return null;
  }
  async function chooseAll() {
    const trigger=only(all(shell,'[data-testid="mention-list-button"]').map(el=>el.closest('button,[role="button"]')).filter(Boolean));
    const hint='请在 DM 中点 @ 选择所有人，点 OK 后重试。';
    if (blocked(trigger) || all(document,choiceSelector).length) stop('C5',hint);
    end();
    await sleep(100);
    check();
    if (editor()!==field || !empty() || !visible(trigger) || document.activeElement!==field) stop('C3','聊天输入框已变化，未覆盖。请先核对草稿。');
    // The native menu trigger opens on pointerdown, not on click.
    if (trigger.getAttribute('aria-haspopup') === 'menu') {
      const event = kind=>new PointerEvent(kind,{bubbles:true,cancelable:true,composed:true,
        button:0,buttons:kind==='pointerdown'?1:0,isPrimary:true,pointerType:'mouse'});
      trigger.dispatchEvent(event('pointerdown'));
      trigger.dispatchEvent(event('pointerup'));
    } else trigger.click();
    const menu=await wait(picker);
    if (!menu || !field.isConnected || !shell.contains(field) || !selectedDM(ch.tab) || !empty()) stop('C5',hint);
    const isChecked = el => el.matches('[aria-checked="true"],[aria-pressed="true"]') ||
      el.querySelector('input:checked,[role="checkbox"][aria-checked="true"],[data-state="checked"]');
    const others = [...menu.box.querySelectorAll('[aria-label^="mention-"]')].filter(el=>el!==menu.option && !el.contains(menu.option));
    if (others.some(isChecked)) stop('C3','DM 已选中其他收件人，请先处理原草稿。');
    if (isChecked(menu.option)) stop('C5','全员选项与聊天框不一致，请先核对。');
    menu.option.click();
    choseSystemAll=true;
    const got=await wait(()=>field.isConnected && selectedAll() && mentionOnly(),18);
    const after=picker();
    if (after && selectedDM(ch.tab) && field.isConnected && (after.box===menu.box || after.option===menu.option) && !hasExtras() &&
        (got || empty())) after.ok.click();
    if (!got || !await wait(()=>!all(document,choiceSelector).length && editor()===field && selectedAll() && mentionOnly())) {
      stop('C6','未确认系统全员标记。请检查聊天草稿，未发送。');
    }
  }

  function selectedAll() {
    // ovice renders the @all link and a separate icon-only removal link.
    const links = [...field.querySelectorAll('a')];
    const mention = only(links.filter(a => clean(a.textContent) === '@all'));
    if (!mention || links.length > 2) return false;
    const markers = [...field.querySelectorAll('[data-mention-id],[data-mention-type]')];
    if ([...field.querySelectorAll('[contenteditable="false"]')].some(el=>!el.contains(mention) && !mention.contains(el))) return false;
    if (markers.some(el => !el.contains(mention) && !mention.contains(el))) return false;
    const extra = links.find(a => a !== mention);
    if (extra && (!mention.contains(extra) || clean(extra.textContent) ||
        extra.matches('[data-mention-id],[data-mention-type]') ||
        extra.children.length !== 1 || !extra.firstElementChild.matches('svg'))) return false;
    const title = clean(mention.getAttribute('title') || mention.getAttribute('aria-label'));
    return /^(All users|所有用户|全体用户|全員|すべてのユーザー)$/i.test(title) ||
      (choseSystemAll && (!title || title==='@all'));
  }
  const mentionOnly = () => clean(field.innerText)==='@all';
  // Only the native control paired with this visible composer can authorize sending.
  function sendControl() {
    const ch = channel();
    if (!ch || editor()!==field || !ch.parent.contains(field)) return null;
    return only(all(ch.parent,'button[data-testid="send-button"]').filter(btn =>
      !btn.closest('[role="list"],[role="log"],[role="listitem"]')));
  }
  function canSend() {
    const btn = sendControl();
    return !!btn && !btn.matches(':disabled,[aria-disabled="true"],[data-disabled="true"]') &&
      !btn.closest('[inert],[aria-busy="true"]') && getComputedStyle(btn).pointerEvents!=='none';
  }
  function pastePlain(body) {
    const data = new DataTransfer();
    data.setData('text/plain',body);
    return !field.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,composed:true,clipboardData:data}));
  }
  async function appendBody() {
    const body = ' ' + text.trimEnd();
    // Quill restores its own selection asynchronously after choosing a mention.
    await sleep(140);
    check();
    if (editor()!==field || hasExtras() || !selectedAll() || !mentionOnly()) stop('C6','请检查聊天草稿。');
    field.focus({preventScroll:true});
    // Do not paste into a caret restored before the mention.
    const sel = document.getSelection();
    const link=field.querySelector('a');
    if (!sel?.isCollapsed || !field.contains(sel.anchorNode) || link.contains(sel.anchorNode) ||
        sel.getRangeAt(0).comparePoint(link,0)!==-1) end();
    const claimed = pastePlain(body);
    // Quill may apply its paste asynchronously. Never replay an accepted
    // transaction, even if only the mention is visible for the first second.
    const nativeFallback = !claimed && !field.classList.contains('ql-editor');
    if (await wait(draftMatches,nativeFallback ? 10 : 32)) return;
    if (nativeFallback && editor()===field && !hasExtras() && selectedAll() && mentionOnly() && document.activeElement===field) {
      end();
      // A normal insertText containing newlines creates paragraphs; avoid
      // introducing extra line breaks or replaying a delayed paste.
      const parts=body.split('\n');
      for (let i=0;i<parts.length;i++) {
        if (i && (editor()!==field || document.activeElement!==field ||
            !field.contains(document.getSelection()?.anchorNode) ||
            !document.execCommand('insertLineBreak',false))) stop('C7','请检查聊天草稿，未发送。');
        if (parts[i]) insert(parts[i]);
      }
    }
    if (!await wait(draftMatches,12)) stop('C7',mismatchHint('聊天草稿与结果不一致，已暂停发布。'));
  }
  async function ready() {
    const valid = () => draftMatches() && canSend();
    if (!await wait(valid,10)) {
      // A stale editor can display the pasted text without enabling Send.
      // Re-enter the final character as a native edit, without touching the mention.
      // Never change another draft, change the posted text or enable controls ourselves.
      if (draftMatches() && document.activeElement===field && sendControl()) {
        const walker = document.createTreeWalker(field,NodeFilter.SHOW_TEXT);
        let last = null;
        while (walker.nextNode()) {
          const node=walker.currentNode;
          if (!node.parentElement.closest('a,[contenteditable="false"]') && clean(node.data)) last=node;
        }
        if (last && text.trimEnd().endsWith(clean(last.data))) {
          const value=Array.from(last.data).at(-1);
          const range=document.createRange();
          range.setStart(last,last.length-value.length);
          range.setEnd(last,last.length);
          const selection=document.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          if (draftMatches()) insert(value);
        }
      }
      if (!await wait(valid,16)) return false;
    }
    await sleep(120);
    return valid();
  }
  function readDraft() {
    if (!current() || editor()!==field || !selectedAll() || hasExtras()) return null;
    const raw = clean(field.innerText);
    return raw.startsWith('@all') ? normalizeDraft(raw.slice(4)) : null;
  }
  // Only a valid clock in the generated first line may be adjusted by the host.
  // Everything after it, including numbers in display names, must match.
  const timeHeader = text.startsWith('最后一轮分组来啦～')
    ? /^最后一轮分组来啦～\n\d+ 分钟后（(?:明天 )?(?:[01]\d|2[0-3]):[0-5]\d）/
    : /^新一轮分组来啦～ 到 (?:明天 )?(?:[01]\d|2[0-3]):[0-5]\d 下一轮分组/;
  let adjusted=false;
  function syncTime() {
    if (!updatePreview || signal?.aborted) return;
    const actual = readDraft();
    if (!actual || actual===expected) return;
    const next = actual.match(timeHeader)?.[0];
    if (next && next.split('（')[0].includes('分钟后') && next.split('（')[0]!==expected.split('（')[0]) return;
    if (!next || !timeHeader.test(expected) || expected.replace(timeHeader,next)!==actual) return;
    adjusted=true;
    text = text.replace(timeHeader,next);
    expected = actual;
    updatePreview(text);
  }
  const draftMatches = () => readDraft()===expected;

  // The round time is fixed in the preview. Never substitute the current clock
  // or expose names from a changed draft in the status line.
  function mismatchHint(fallback) {
    const actual = readDraft();
    if (actual === null) {
      if (!current() || editor()!==field) return 'DM 输入框已切换，未发送。请重新打开 DM 核对。';
      if (hasExtras()) return 'DM 中有附件，未发送。请先处理附件。';
      if (!selectedAll()) return '未识别到唯一的全员提及，未发送。请在 DM 核对 @all。';
      return fallback;
    }
    const header = /^新一轮分组来啦～ 到 ((?:明天 )?\d{2}:\d{2}) 下一轮分组/;
    const previewTime = expected.match(header)?.[1];
    const draftTime = actual.match(header)?.[1];
    if (previewTime && draftTime && previewTime !== draftTime &&
        actual.replace(header,'')===expected.replace(header,'')) {
      return '预览是 ' + previewTime + '，DM 是 ' + draftTime + '。未发送，请核对时间。';
    }
    if (actual !== expected) {
      if (!actual) return 'DM 里只有 @all，未发送。请检查草稿后重试。';
      const lines = expected.split('\n');
      const draftLines = actual.split('\n');
      const index = lines.findIndex((line,i)=>line!==draftLines[i]);
      if (index < 0) return 'DM 中多出了内容，未发送。请核对草稿末尾。';
      const group = lines[index].match(/^(\d{3,})\. /);
      if (group) return '从第 ' + group[1] + ' 组起，DM 与预览不一致，未发送。';
      return 'DM 中的开场文字与预览不一致，未发送。请核对正文。';
    }
    return fallback;
  }
  function normalizeDraft(value) {
    // DM can render empty paragraphs as zero, one or several blank lines.
    // Compare every nonempty line in order, including punctuation and internal
    // spaces in names. Never normalize the text we display, copy or send.
    return clean(value).split('\n').map(line=>line.trim()).filter(Boolean).join('\n');
  }
  let expected = normalizeDraft(text);
  check();
  if (!clean(text) || text.length>4990 || /[@＠]/.test(text)) stop('C0','文字过长或包含其他 @ 符号，请复制后核对。');
  let ch = channel();
  if (!ch) {
    const control = opener();
    if (control && !control.matches('[aria-pressed="true"],[aria-expanded="true"]')) control.click();
    ch = await wait(channel);
  }
  if (!ch || blocked(ch.tab)) stop('C1','请打开聊天，确认 DM 标签可用后重试。');
  // Stick to DM through selection, paste and confirmation. Never reuse a room editor.
  context = ch.title;
  if (!active(ch.tab)) {
    // Radix tabs activate on primary mousedown. Other ovice layouts use click.
    const target = ch.tab;
    const mouse = {bubbles:true,cancelable:true,composed:true,button:0,buttons:1};
    target.dispatchEvent(new MouseEvent('mousedown', mouse));
    if (target.isConnected) target.dispatchEvent(new MouseEvent('mouseup', {...mouse,buttons:0}));
    await sleep(100);
    check();
    if (channel()?.tab===target && !active(target) && !blocked(target)) target.click();
  }
  // A tab transition can reuse the drawer while Quill remounts.
  // Require the same visible editor and initial content across consecutive polls.
  let previous, stable=0, initial;
  const field = await wait(()=>{
    const candidate=editor();
    const value=candidate && clean(candidate.innerText);
    stable=candidate && candidate===previous && initial===value ? stable+1 : 0;
    previous=candidate;
    initial=value;
    return stable>=3 && candidate;
  },38);
  if (!field) stop('C2','DM 输入框尚未就绪，请检查聊天权限后重试。');
  ch = channel();
  const shell = ch.parent;
  if (hasExtras()) stop('C3','聊天中已有附件，请先处理。');
  const sameDraft = draftMatches();
  if (!sameDraft && !(selectedAll() && mentionOnly())) {
    if (!empty()) {
      if (/^(?:all|ll|@all)$/i.test(clean(field.innerText)) && !field.querySelector('a')) {
        stop('C3','聊天框里有普通文字，尚未选中全员。请清除残留文字后重试。');
      }
      stop('C3',mismatchHint('DM 已有草稿，未覆盖。请先处理草稿。'));
    }
    await chooseAll();
  }
  check();
  if (!sameDraft) {
    if (editor()!==field || hasExtras() || !selectedAll() || !mentionOnly()) stop('C6','请检查聊天草稿。');
    await appendBody();
  } else {
    field.focus({preventScroll:true});
  }
  if (!await ready()) {
    if (!draftMatches()) stop('C7',mismatchHint('请核对 DM 中的 @all 和草稿，未发送。'));
    stop('C9','ovice 发送按钮未就绪。请核对草稿，稍后可重试。');
  }
  // Start observing only after a verified draft. Never adopt an old draft
  // that happened to contain the same names and a different time.
  let used = false;
  // Attached only to the drawer holding this verified DM draft. Native sends
  // are observed, never intercepted or replayed. No chat history is needed.
  let clearCheck;
  let disposed=false, submitting=false, changed=false, poll;
  const edits = new MutationObserver(()=>{
    if (disposed || submitting || !current() || editor()!==field) return;
    syncTime();
    if (!manual) return;
    clearTimeout(clearCheck);
    if (empty()) {
      // Allow editors to replace the contents in several DOM operations.
      clearCheck=setTimeout(()=>{
        if (!submitting && !disposed && current() && editor()===field && empty()) manual.cleared();
      },350);
      return;
    }
    const modified=!draftMatches();
    if (modified!==changed) {
      changed=modified;
      manual.changed(modified);
    }
  });
  function onManual(event) {
    if (!event.isTrusted || disposed || used || submitting || !current()) return;
    if (event.type==='keydown') {
      if (!field.contains(event.target) || event.key!=='Enter' || event.repeat ||
          event.isComposing || event.shiftKey || event.altKey ||
          !(event.ctrlKey || event.metaKey)) return;
    } else if (!event.target.closest?.('button[data-testid="send-button"]')) return;
    if (editor()!==field || !canSend()) return;
    if (event.type==='click' && !sendControl()?.contains(event.target)) return;
    const actual=readDraft();
    if (!actual || !/^\d{3,}\.\s*\S/m.test(actual) ||
        (!/^(新一轮|最后一轮)分组来啦/.test(actual) && !actual.split('\n').some(line=>
          /^\d{3,}\. /.test(line) && expected.split('\n').includes(line)))) return;
    const sentAt=Date.now();
    const body=actual===expected?null:clean(clean(field.innerText).slice(4));
    submitting=true;
    manual.pending(true);
    let sawClear=false;
    function reset() {
      submitting=false;
      manual.pending(false);
    }
    function verify() {
      if (disposed || signal?.aborted) return;
      if (!current() || editor()!==field) return reset();
      if (empty()) {
        if (sawClear) {
          used=true;
          dispose();
          manual.sent(sentAt,body);
          return;
        }
        sawClear=true;
      } else if (sawClear || readDraft()!==actual) {
        return reset();
      }
      if(Date.now()-sentAt>=3000)return reset();
      poll=setTimeout(verify,80);
    }
    poll=setTimeout(verify,0);
  }

  const dispose = () => {
    disposed=true;
    clearTimeout(poll);
    clearTimeout(clearCheck);
    shell.removeEventListener('click',onManual,true);
    shell.removeEventListener('keydown',onManual,true);
    edits.disconnect();
    signal?.removeEventListener('abort',dispose);
  };
  if (updatePreview && !signal?.aborted) {
    if (manual) {
      shell.addEventListener('click',onManual,true);
      shell.addEventListener('keydown',onManual,true);
    }
    edits.observe(field,{characterData:true,childList:true,subtree:true});
    signal?.addEventListener('abort',dispose,{once:true});
  }
  const confirm = async () => {
    if (used) stop('C8','已操作过发送，请查看聊天记录。');
    dispose();
    syncTime();
    if (!draftMatches()) stop('C8',mismatchHint('频道、提及或草稿已变化，请在聊天框核对。'));
    const send = sendControl();
    if (!send || !canSend()) stop('C9','ovice 暂时无法发送，请稍后重试。');
    used = true;
    // Let ovice perform its usual validation. Never retry an ambiguous submission.
    send.click();
    for (let n=0; n<24 && current(); n++) {
      await sleep(100);
      if (editor()===field && !clean(field.innerText)) return true;
    }
    return false;
  };
  // Remove only the precise draft we inserted, never a pre-existing or edited message.
  confirm.cancel = async () => {
    if (used || adjusted || sameDraft || !choseSystemAll || !draftMatches() || signal?.aborted) return false;
    field.focus({preventScroll:true});
    if (document.activeElement!==field || !draftMatches()) return false;
    const range=document.createRange();
    range.selectNodeContents(field);
    const selection=document.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    if (!draftMatches() || !field.contains(selection.anchorNode) || !field.contains(selection.focusNode)) return false;
    dispose();
    document.execCommand('delete', false);
    await sleep(150);
    return current() && editor()===field && empty();
  };
  confirm.dispose = dispose;
  return confirm;
}

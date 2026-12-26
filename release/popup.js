'use strict';

function isWorkspace(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
    if (/^\/(?:ws\/[^/]+\/)?(?:lobby|login|signup|auth)(?:\/|$)/i.test(url.pathname)) return false;
    const currentHost = ['app.ovice.com', 'app.rc.ovice.com'].includes(url.hostname);
    return (currentHost && /^\/ws\/[^/]+/.test(url.pathname)) ||
      /^(?:[a-z0-9-]+\.)+ovice\.in$/.test(url.hostname);
  } catch {
    return false;
  }
}

function bindBreakout(root, panel) {
  const $ = id => root.getElementById(id);
  const size = $('groupSizeInput'), minutes = $('minutesInput');
  const group = $('groupButton'), chat = $('chatButton'), result = $('result');
  const status = $('status'), more = $('more'), fallback = $('fallback'), manual = $('namesInput');
  const examples = ['小林','阿青','Mia','Kai','小满','Yuki','小周','Ezra','Ada'];
  const settings = [[size, $('lessPeople'), $('morePeople'), Number.MAX_SAFE_INTEGER],
    [minutes, $('lessMinutes'), $('moreMinutes'), 1440]];
  const alive = () => !panel || panel.alive();
  const put = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const svgNS = 'http://www.w3.org/2000/svg';
  const paths = {
    shuffle:'M2 5h2c5 0 7 10 11 10h3M15 12l3 3-3 3M2 15h2q2 0 4-3M12 8q2-3 4-3h2M15 2l3 3-3 3',
    send:'M18 2 2 9l7 2 3 7 6-16ZM9 11l9-9',
    check:'m3 10 5 5 9-10',
    gear:'M8 2h4l.5 2 1.6.9 2-.6 2 3.4-1.5 1.4v1.8l1.5 1.4-2 3.4-2-.6-1.6.9-.5 2H8l-.5-2-1.6-.9-2 .6-2-3.4 1.5-1.4V9.1L1.9 7.7l2-3.4 2 .6L7.5 4ZM13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    copy:'M7 7h10v10H7ZM4 13H3V3h10v1',
    bolt:'M12 1 3.5 11H9L7.5 19 16.5 9H11Z',
    stop:'M5.5 5.5h9v9h-9Z'
  };
  function label(button, text, icon) {
    if (button.dataset.icon === icon && button.textContent === text) return;
    button.textContent = text;
    button.dataset.icon = icon;
    const doc = root.ownerDocument || root;
    if (!paths[icon] || !doc.createElementNS) return;
    const svg = doc.createElementNS(svgNS,'svg'), path = doc.createElementNS(svgNS,'path');
    const n = ['copy','shuffle'].includes(icon) ? 14 : 16;
    for (const [key,value] of Object.entries({'aria-hidden':'true',width:n,height:n,viewBox:'0 0 20 20',
      fill:'none',stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round','stroke-width':1.7})) svg.setAttribute(key,value);
    path.setAttribute('d',paths[icon]);
    svg.append(path);
    if (icon==='bolt'||icon==='stop')path.setAttribute('fill','currentColor');
    button.prepend(svg);
  }
  // Only these two preferences are persisted. A running clock and a draft have independent lifetimes.
  let prefs = {n:3,m:15}, first = true, editing = true, busy = false, touched = false;
  let active = null, draft = null, confirm = null, revision = 0, readyAt = 0, uncertain = false;
  const quick=$('quick');
  label(quick,'','bolt');label($('endSession'),'','stop');label($('copyButton'),'复制结果','copy');
  let lockedUntil=0;
  const current = () => !!draft && active?.id === draft.id;
  const stored = p => p && Number.isSafeInteger(p.n) && p.n>0 && Number.isInteger(p.m) && p.m>0 && p.m<=1440;
  const publishable = () => draft && draft.source !== 'demo' && panel?.publish;
  function remember(p) {
    prefs = p; first = false;
    if (panel && globalThis.chrome?.storage) chrome.storage.local.set({breakoutSettings:p}, () => { void chrome.runtime.lastError; });
  }
  function restore() {
    size.value=String(prefs.n); minutes.value=String(prefs.m);
  }
  function valid() {
    if (!Number.isSafeInteger(size.valueAsNumber) || size.valueAsNumber<1) {
      status.textContent='每组人数请填 1 或更大的整数。'; return false;
    }
    if (!Number.isInteger(minutes.valueAsNumber) || minutes.valueAsNumber<1 || minutes.valueAsNumber>1440) {
      status.textContent='每轮时长请填 1 到 1440 之间的整数（分钟）。'; return false;
    }
    return true;
  }
  function syncSettings() {
    const n=size.valueAsNumber, m=minutes.valueAsNumber;
    if (Number.isSafeInteger(n) && n>0) $('kettles').dataset.level=n<=2?'1':n===3?'2':'3';
    for (const [input,minus,plus,max] of settings) {
      input.dataset.digits=String(Math.min(4,Math.max(1,input.value.length)));
      minus.disabled=busy||input.valueAsNumber<=1;
      plus.disabled=busy||input.valueAsNumber>=max;
    }
    let text='开始分组';
    if (editing && draft) {
      if (n===prefs.n && m===prefs.m) text='完成';
      else if (!draft) text='保存并开始分组';
      else if (current()) text='保存并开始下一轮';
      else text=n===prefs.n?'保存并更新时间':'保存并重新分组';
    }
    put(group,text);
  }
  function setBusy(value) {
    busy=value;
    for (const id of ['groupButton','chatButton','copyButton','nextButton','last','remix','edit','back','manualButton','demoButton',
      'groupSizeInput','minutesInput','endSession','endText','cancelDraft','sendCopy','namesInput']) $(id).disabled=value;
    $('copyButton').disabled=value||!draft;
    $('edit').disabled=value||!!confirm||uncertain||(current()&&draft.last);
    syncSettings();controls();
  }
  function controls() {
    quick.disabled=busy||!!(confirm&&draft?.changed)||!panel?.publish||uncertain||draft?.source==='demo'||
      (current()&&draft.last&&!confirm)||(editing&&!!draft&&!current())||
      Date.now()<lockedUntil||!!(confirm&&Date.now()<readyAt);
    $('endSession').disabled=busy||!draft;
    chat.disabled=busy||!!(confirm&&draft?.changed);
    $('last').disabled=busy||!!(confirm&&draft?.changed);
  }
  function signature(rows,n) {
    if (n===1 || rows.length===1) return JSON.stringify(rows);
    return JSON.stringify(rows.map(row=>JSON.stringify([...row].sort())).sort());
  }
  function shuffle() {
    const {names,n}=draft;
    const before=signature(draft.rows,n);
    for(let attempt=0;attempt<24;attempt++){
      const list=names.slice();
      for(let i=list.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [list[i],list[j]]=[list[j],list[i]];
      }
      draft.rows=[];
      for(let i=0;i<list.length;i+=n) draft.rows.push(list.slice(i,i+n));
      if(signature(draft.rows,n)!==before)break;
    }
    draft.list=draft.rows.map((row,i)=>String(i+1).padStart(3,'0')+'. '+row.join(' - ')).join(' / \n')+'\n';
    draft.frozen=false;
    revision++;
    preview();
    reveal();
  }
  function reveal() {
    if (!result.parentElement) return;
    const box=result.parentElement;
    box.scrollTop=0;
    box.classList.remove('reveal'); void box.offsetWidth; box.classList.add('reveal');
  }
  // DM innerText can emit several breaks per empty paragraph. Restore the
  // panel's spacing only after a manual send, without rewriting the editor.
  function editedPreview(body) {
    const groupLine = /^\s*\d{3,}\.\s*\S/;
    const lines = body.replace(/\r\n?/g,'\n').replace(/\n(?:[ \t\u00a0]*\n)+/g,'\n\n').split('\n');
    return lines.filter((line,i)=>{
      if(line || !i || i===lines.length-1) return true;
      const before=lines[i-1], after=lines[i+1];
      if(groupLine.test(before) && groupLine.test(after)) return false;
      return !(before.trim()==='最后一轮分组来啦～' && /^\s*\d+\s*分钟后/.test(after));
    }).join('\n');
  }
  function preview(now=Date.now()) {
    if(!draft||current()||draft.frozen||confirm||uncertain)return;
    const end=new Date(now+draft.m*60000);
    const day=end.toDateString()===new Date(now).toDateString()?'':'明天 ';
    const time=day+[end.getHours(),end.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
    const intro=draft.last?'最后一轮分组来啦～\n'+draft.m+' 分钟后（'+time+'），大家可以自由串组，也可以自行离开～':
      '新一轮分组来啦～ 到 '+time+' 下一轮分组';
    put(result,intro+'\n\n分组时尽可能让每个人都有分享机会~给彼此反馈~\n\n'+draft.list);
  }
  function tick() {
    if(!alive())return;
    if(!busy)preview();
    const left=active?active.end-Date.now():0;
    const mode=!active?'idle':left<=0?'due':left<=60000?'soon':'run';
    const sec=Math.max(0,Math.ceil(left/1000));
    const time=[Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':');
    const suffix=mode==='due'?'时间到':'剩 '+time;
    const prefix=active?(active.last?'最后一轮':'第 '+active.id+' 轮'):'';
    globalThis.breakoutKettle?.setMode(mode,active?prefix+' · '+suffix:'');
    controls();
    const pending=editing?minutes.valueAsNumber:prefs.m;
    const standby=Number.isInteger(pending)&&pending>0&&pending<=1440?String(pending).padStart(2,'0')+':00':'--:--';
    $('remaining').dataset.tone=mode;
    put($('remaining'),!active?standby:mode==='due'?'时间到':time);
    $('owner').hidden=!active||current();
    put($('owner'),active&&!current()?prefix:'');
    $('roundState').dataset.tone=current()?mode==='due'?'due':'run':'ready';
    put($('roundState'),draft&&!editing?'第 '+draft.id+' 轮':'');
    put($('modeText'),!draft||editing?'':uncertain?'请核对':confirm?'待确认':!current()?'待发送':mode==='due'?'':'进行中');
  }
  function render() {
    const showing=!!draft&&!editing, live=current(), final=live&&draft.last;
    $('back').hidden=!editing||!draft;
    more.hidden=!editing;
    $('endSession').hidden=false;
    $('endText').hidden=!showing||!!confirm||(!live&&!uncertain);
    $('demoButton').hidden=!!draft;
    $('setup').hidden=!editing;
    $('params').hidden=!editing;
    $('toolbar').hidden=editing;
    $('toolbar').dataset.split=showing&&(!live||final)?'yes':'no';
    label($('edit'),'每组 '+prefs.n+' 人 · 每轮 '+prefs.m+' 分钟',final||confirm||uncertain?'':'gear');
    $('lastOption').hidden=!showing||live||uncertain;
    $('lastTag').hidden=!final;
    $('last').checked=!!draft?.last;
    $('lastOption').dataset.on=draft?.last?'yes':'no';
    $('resultRow').hidden=!showing;
    result.hidden=!showing;
    $('audience').hidden=!showing||!publishable()||(live&&!confirm&&!draft.sent);
    group.hidden=(!panel&&(!editing||first))||showing;
    $('accessNote').hidden=!!panel||showing;
    $('remix').hidden=!showing||!!confirm||live||uncertain;
    $('cancelDraft').hidden=!showing||!confirm;
    $('sendCopy').hidden=!showing||!live||!!confirm||draft.sent||!publishable()||uncertain;
    $('nextButton').hidden=!showing||!!confirm||!live||final||uncertain;
    chat.hidden=!showing||!publishable()||(!confirm&&live)||uncertain;
    chat.dataset.confirm=confirm?'yes':'no';
    put(chat,confirm?'确认发送并通知所有人':'发送结果到聊天框并 at 所有人');
    label($('remix'),'换一换','shuffle');
    put($('summary'),draft?.manualEdit?'已手动编辑':draft?(draft.source==='demo'?'示例 · ':draft.source==='manual'?'手动 · ':'')+draft.names.length+' 人 · '+draft.rows.length+' 组':'');
    setBusy(busy);
    tick();
  }
  function release() {
    confirm?.dispose?.();confirm=null;revision++;uncertain=false;
    if(draft)draft.changed=false;
  }
  function finish() {
    if(busy||!draft)return;
    const wasDraft=!!confirm;
    release();active=null;draft=null;editing=true;lockedUntil=0;
    result.textContent='';manual.value='';fallback.hidden=true;fallback.open=false;
    status.textContent=wasDraft?'已结束分组，DM 草稿仍保留。':'';
    restore();render();
  }
  async function run(source) {
    if(busy||!alive())return;
    touched=true;
    if(!valid())return;
    const p={n:size.valueAsNumber,m:minutes.valueAsNumber};
    if(source==='manual'&&fallback.hidden)return;
    if(source!=='manual'){fallback.hidden=true;fallback.open=false;manual.value=''}
    setBusy(true);
    try {
      let names;
      if(source==='demo')names=examples;
      else if(source==='manual') {
        names=[...new Set(manual.value.split(/\r\n?|\n/).map(s=>s.trim()).filter(Boolean))];
        if(!names.length){status.textContent='请先输入名单，每行一个显示名。';return}
      } else {
        if(!panel){status.textContent='请先进入 ovice 空间。';return}
        status.textContent='正在读取在线名单…';
        const data=await panel.read();
        if(!alive())return;
        if(!data?.success||!Array.isArray(data.names)||!data.names.length){
          status.textContent=data?.error||'[L0] 没有收到在线名单，可手动输入。';
          fallback.hidden=false;return;
        }
        names=data.names;
      }
      release();
      if(source!=='demo')remember(p);
      else {prefs=p;first=false}
      draft={...p,id:(active?.id||0)+1,source,names,rows:current()?draft.rows:[],last:false};
      manual.value='';fallback.hidden=true;fallback.open=false;editing=false;
      shuffle();
      status.textContent=source==='demo'?'示例使用虚构名字，无法发送。':'仅填入草稿，确认后发布。';
      return true;
    }catch{
      status.textContent='[P0] 无法读取名单，请确认已允许本次访问。';
      fallback.hidden=false;
    }finally{setBusy(false);render()}
  }
  function start(now,sent) {
    active={id:draft.id,end:now+draft.m*60000,last:draft.last};
    draft.sent=sent;draft.frozen=true;
    if(sent)lockedUntil=Date.now()+1800;
  }
  async function copy() {
    if(busy||!draft||editing||!alive())return;
    const now=Date.now();
    preview(now);
    setBusy(true);
    try{
      await navigator.clipboard.writeText(result.textContent);
      if(!alive())return;
      const wasLive=current();
      if(!wasLive)start(now,false);
      status.textContent='已复制。';
    }catch{status.textContent='复制失败，请选中上方全文手动复制。'}
    finally{setBusy(false);render()}
  }
  async function post(event,immediate=false) {
    if(!event.isTrusted||event.detail>1||busy||!publishable()||!alive()||editing||uncertain||draft.sent)return;
    if(confirm&&(draft.changed||Date.now()<readyAt))return;
    const token=confirm?revision:++revision;
    const matches=()=>alive()&&token===revision;
    let sending=!!confirm;
    let copied=false;
    preview();
    setBusy(true);
    try{
      if(!sending){
        const body=result.textContent;
        try{await navigator.clipboard.writeText(body);copied=true}
        catch{status.textContent='未能复制，请允许剪贴板写入后重试。尚未发布。';return}
        if(!matches())return;
        status.textContent='结果已复制，正在准备 DM 草稿…';
        const send=await panel.publish(body,matches,updated=>{
          if(matches()){result.textContent=updated;status.textContent='已按 DM 草稿更新时间，请核对后发送。'}
        },panel.signal,immediate?null:{
          pending(value) {
            if(!matches()||!confirm)return;
            setBusy(value);
          },
          sent(when,editedBody) {
            if(!matches()||!confirm||draft.sent)return;
            if(editedBody!==null){
              result.textContent=editedPreview(editedBody);
              draft.manualEdit=true;
            }
            release();
            start(when,true);
            status.textContent='';
            setBusy(false);render();reveal();
          },
          cleared() {
            if(!matches()||!confirm||busy)return;
            release();
            if(!current())draft.frozen=false;
            status.textContent='DM 草稿已清空。';
            render();
          },
          changed(changed) {
            if(!matches()||!confirm||busy)return;
            draft.changed=changed;
            status.textContent=changed?'已编辑，请在 DM 中发送。':'已复制并填入 DM。请核对 @all 和名单。';
            render();
          }
        });
        if(!matches()){send.dispose?.();return}
        confirm=send;draft.changed=false;draft.frozen=true;
        readyAt=Date.now()+700;
        if(result.parentElement)result.parentElement.scrollTop=0;
        status.textContent='已复制并填入 DM。请核对 @all 和名单。';
        if(!immediate)return;
      }
      if(!matches()||!confirm)return;
      sending=true;
      const now=Date.now();
      status.textContent='正在提交…';
      const cleared=await confirm();
      if(!matches())return;
      confirm=null;
      if(cleared){
        start(now,true);
        status.textContent='';
      }else{
        uncertain=true;
        status.textContent='暂未确认发送结果，请先查看聊天记录，避免重复发布。';
      }
    }catch(err){
      if(!matches())return;
      const reason=/^\[C\d\]/.test(err?.message)?err.message:'请检查聊天草稿。';
      status.textContent=(copied?'结果已复制。':'')+reason;
      confirm?.dispose?.();confirm=null;
      if(sending&&!/^\[C[89]\]/.test(reason))uncertain=true;
    }finally{if(matches()){setBusy(false);render()}}
  }
  // A pending preview keeps its exact membership and last-round flag.
  quick.addEventListener('click',async e=>{
    if(!e.isTrusted||e.detail>1||quick.disabled||busy||!alive()||uncertain||!panel?.publish)return;
    if(!draft||(current()&&!confirm)){
      if(!await run('online'))return;
    }
    if(!alive()||busy||editing||!draft||draft.sent)return;
    await post(e,true);
  });
  async function cancel() {
    if(!confirm||busy)return;
    const remove=confirm.cancel;
    setBusy(true);
    let cleared=false;
    try{cleared=!!(await remove?.())}catch{}
    release();
    if(!current())draft.frozen=false;
    status.textContent=cleared?'草稿已取消。':'未清除 DM 内容，请在聊天框核对。';
    setBusy(false);render();
    return cleared;
  }
  $('last').addEventListener('change',async e=>{
    if(!draft||current()||busy||uncertain||!e.isTrusted)return;
    const value=$('last').checked;
    const refilling=!!confirm;
    if(refilling&&!await cancel())return;
    if(!alive())return;
    draft.last=value;draft.frozen=false;revision++;
    render();reveal();
    if(refilling)await post(e);
  });
  $('cancelDraft').addEventListener('click',cancel);
  $('remix').addEventListener('click',()=>{
    if(busy||!draft||current()||confirm)return;
    shuffle();render();status.textContent=draft.source==='demo'?'示例名单已重排。':'仅填入草稿，确认后发布。';
  });
  $('edit').addEventListener('click',()=>{
    if(busy||confirm||current()&&draft.last)return;
    editing=true;status.textContent='';restore();render();
  });
  $('back').addEventListener('click',()=>{
    if(!draft||busy)return;
    editing=false;fallback.hidden=true;restore();status.textContent='';render();
  });
  group.addEventListener('click',async e=>{
    if(busy||e.detail>1||!valid())return;
    if(editing&&draft){
      const n=size.valueAsNumber,m=minutes.valueAsNumber;
      if(n===prefs.n&&m===prefs.m){editing=false;render();return}
      if(draft&&!current()){
        if(draft.source!=='demo')remember({n,m});else prefs={n,m};
        const different=n!==draft.n;
        draft.n=n;draft.m=m;draft.frozen=false;editing=false;
        if(different)shuffle();
        status.textContent='';render();return;
      }
    }
    await run(draft?.source==='demo'?'demo':'online');
  });
  $('nextButton').addEventListener('click',e=>{
    if(e.detail>1||busy||confirm||!draft)return;
    if(draft.last||uncertain||!current())return;
    return run(draft.source==='demo'?'demo':'online');
  });
  $('endSession').addEventListener('click',finish);
  $('endText').addEventListener('click',finish);
  $('copyButton').addEventListener('click',copy);
  chat.addEventListener('click',post);
  $('sendCopy').addEventListener('click',post);
  $('manualButton').addEventListener('click',()=>run('manual'));
  $('demoButton').addEventListener('click',()=>run('demo'));
  for(const [input,minus,plus] of settings){
    function change(){touched=true;status.textContent='';syncSettings();tick()}
    input.addEventListener('input',change);
    minus.addEventListener('click',()=>{input.stepDown();change()});
    plus.addEventListener('click',()=>{input.stepUp();change()});
  }
  render();
  if(panel&&globalThis.chrome?.storage){
    chrome.storage.local.get('breakoutSettings',data=>{
      const setting=data?.breakoutSettings;
      if(chrome.runtime.lastError||touched||!alive()||!stored(setting))return;
      prefs=setting;first=false;editing=true;restore();render();
    });
  }
  if(panel?.signal){
    const timer=setInterval(tick,250);
    root.ownerDocument?.addEventListener('visibilitychange',tick,{signal:panel.signal});
    panel.signal.addEventListener('abort',()=>{clearInterval(timer);release()},{once:true});
  }
}

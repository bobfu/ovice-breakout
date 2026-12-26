'use strict';
const byId = id => document.getElementById(id);
const people = ['小林','阿青','Mia','小满','Yuki','阿海','小周','Ezra','Ada'];
let size = 3;
function adjust(change) {
  size = Math.max(1, Math.min(people.length, size + change));
  byId('count').textContent = size;
  byId('minus').disabled = size === 1;
  byId('plus').disabled = size === people.length;
  byId('kettles').style.width = (size <= 2 ? 94 : size === 3 ? 134 : 174) + 'px';
}
function draw() {
  const names = people.slice();
  for(let i=names.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  const list = [];
  for(let i=0;i<names.length;i+=size) {
    const row=document.createElement('li');
    const num=document.createElement('span');
    num.textContent=String(list.length+1).padStart(2,'0');
    row.append(num,names.slice(i,i+size).join(' · '));
    list.push(row);
  }
  byId('roster').replaceChildren(...list);
  byId('roster').scrollTop=0;
  byId('setup').hidden=true;
  byId('grouped').hidden=false;
  byId('again').focus({preventScroll:true});
}
byId('minus').onclick=()=>adjust(-1);
byId('plus').onclick=()=>adjust(1);
byId('start').onclick=byId('again').onclick=draw;
byId('reset').onclick=()=>{
  byId('grouped').hidden=true;
  byId('setup').hidden=false;
  byId('start').focus({preventScroll:true});
};
const gallery=[
  ['01-groups','分组消息预览，可复制或换一换'],
  ['03-chat','核对草稿后发送，或用闪电直接通知所有人'],
  ['04-timer','倒计时还剩 42 秒，水壶加速冒气'],
  ['05-last','最后一轮结束后，可以自由串组或离开']
];
const tabs = document.querySelectorAll('[data-page]');
for (const tab of tabs) tab.onclick=()=>{
  const [image,alt] = gallery[Number(tab.dataset.page)];
  byId('screen').src='images/'+image+'.png';
  byId('screen').alt=alt;
  for(const button of tabs) button.setAttribute('aria-pressed', String(tab===button));
};

'use strict';
bindBreakout(document, null);
const hint = document.getElementById('accessNote');
hint.textContent = location.hash === '#refresh'
  ? '扩展暂未连接到当前空间。请刷新咖啡馆页面后重试，并检查扩展的网站访问权限。'
  : '请在 ovice 空间使用。已经在空间里？请检查扩展的网站访问权限，然后刷新该页。';
document.getElementById('groupButton').hidden = true;

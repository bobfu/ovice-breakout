'use strict';
importScripts('popup.js'); // Shared workspace URL check. No DOM access at load time.
const bundle = chrome.runtime.getManifest().content_scripts[0];
const pending = new Map();
function attach(tab) {
  const id = tab.id;
  if (!Number.isInteger(id) || tab.discarded || !isWorkspace(tab.url)) return Promise.resolve(false);
  if (!pending.has(id)) {
    const job = chrome.scripting.executeScript({
      target: {tabId:id, frameIds:[0]}, files:bundle.js
    }).then(()=>true,()=>false).finally(()=>pending.delete(id));
    pending.set(id,job);
  }
  return pending.get(id);
}

// Already-open pages do not get the usual document_idle registration retroactively.
chrome.runtime.onInstalled.addListener(async ({reason}) => {
  if (reason !== 'install' && reason !== 'update') return;
  try {
    const tabs = await chrome.tabs.query({url:bundle.matches});
    await Promise.all(tabs.map(attach));
  } catch { /* A toolbar click can still attach on demand. */ }
});

function toggle(id) {
  return new Promise(resolve => {
    chrome.tabs.sendMessage(id, {type:'toggle-breakout'}, {frameId:0}, ok => {
      resolve(!chrome.runtime.lastError && ok === true);
    });
  });
}

chrome.action.onClicked.addListener(async tab => {
  if (Number.isInteger(tab.id) && await toggle(tab.id)) return;
  const workspace = isWorkspace(tab.url);
  if (workspace && await attach(tab) && await toggle(tab.id)) return;
  // Use a local hint only. Never copy a workspace address into the popup.
  chrome.windows.create({type:'popup',url:chrome.runtime.getURL(workspace ? 'popup.html#refresh' : 'popup.html'),width:398,height:438});
});

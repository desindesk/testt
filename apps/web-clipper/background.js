chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'cwos-clip-page',
    title: 'Clip to Creative Work OS Board',
    contexts: ['page', 'selection', 'image', 'link']
  });
});

chrome.contextMenus.onClicked.addListener(() => {
  chrome.action.openPopup?.().catch(() => undefined);
});

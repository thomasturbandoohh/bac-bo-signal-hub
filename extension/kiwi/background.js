// Clicar no ícone da extensão mostra/esconde o painel no site aberto.
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !/^https?:/.test(tab.url || "")) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "bacbo-toggle" });
  } catch {
    // Aba aberta antes de instalar a extensão: injeta agora e abre.
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    await chrome.tabs.sendMessage(tab.id, { type: "bacbo-toggle" });
  }
});

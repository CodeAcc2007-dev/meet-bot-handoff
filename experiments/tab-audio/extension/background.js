const offscreenUrl = chrome.runtime.getURL("offscreen.html");
let changingCapture = false;

function tellOffscreen(type, data = {}) {
  return chrome.runtime.sendMessage({ target: "audio-probe", type, ...data });
}

async function hasOffscreenDocument() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [offscreenUrl],
  });
  return contexts.length > 0;
}

function setBadge(tabId, text, color) {
  return Promise.all([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color }),
  ]);
}

function isToneFixture(url) {
  try {
    const page = new URL(url);
    return page.protocol === "http:" && page.hostname === "127.0.0.1" && page.pathname === "/tone";
  } catch {
    return false;
  }
}

async function stopCapture(tabId) {
  if (await hasOffscreenDocument()) {
    await tellOffscreen("stop", { tabId });
  }
  await chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
}

async function toggleCapture(tab) {
  if (!Number.isInteger(tab.id) || !isToneFixture(tab.url) || changingCapture) return;
  changingCapture = true;
  try {
    if (await hasOffscreenDocument()) {
      const current = await tellOffscreen("sample");
      if (current.active) {
        if (current.tabId === tab.id) await stopCapture(tab.id);
        return;
      }
    } else {
      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["USER_MEDIA"],
        justification: "Measure the generated tone from the local test tab and route it to playback.",
      });
    }
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    const result = await tellOffscreen("start", { tabId: tab.id, streamId });
    if (result.error) throw new Error(result.error);
    await setBadge(tab.id, "ON", "#087f5b");
  } catch (error) {
    await stopCapture(tab.id).catch(() => {});
    await setBadge(tab.id, "ERR", "#b42318").catch(() => {});
    console.error("Audio probe:", error);
  } finally {
    changingCapture = false;
  }
}

chrome.action.onClicked.addListener(toggleCapture);

// Chrome can keep tab capture active across navigation. Any load ends this test session.
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading") stopCapture(tabId).catch(console.error);
});
chrome.tabs.onRemoved.addListener((tabId) => {
  stopCapture(tabId).catch(console.error);
});

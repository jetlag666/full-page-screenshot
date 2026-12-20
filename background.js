// Full Page Screenshot v0.8.3 — store-friendly (activeTab, scripting, offscreen, downloads).
const RESTRICTED = [/^chrome:/, /^brave:/, /^edge:/, /^about:/, /^file:/, /^chrome-extension:/, /^view-source:/, /^devtools:/, /^https:\/\/chrome\.google\.com\/webstore/, /^https:\/\/chromewebstore\.google\.com/];
const MIN_CAPTURE_INTERVAL = 550;
const OFFSCREEN_URL = "offscreen.html";
let busy = false;
let creatingOffscreen = null;
let pendingEditorCapture = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isTabNavigationError = (err) => {
  const m = String((err && err.message) || err || "");
  return /message port closed|receiving end does not exist|no tab with id|tab was closed|frame with id .* was removed|the tab was closed/i.test(m);
};
const toContent = (tabId, msg) => chrome.tabs.sendMessage(tabId, { target: "content", ...msg });
const toOffscreen = (msg) => chrome.runtime.sendMessage({ target: "offscreen", ...msg });

async function badge(tabId, text, color) {
  try {
    await chrome.action.setBadgeText({ tabId, text });
    if (color) await chrome.action.setBadgeBackgroundColor({ tabId, color });
  } catch (_) {}
}
const clearBadgeLater = (tabId) => setTimeout(() => badge(tabId, ""), 3000);

async function ensureOffscreenDocument() {
  const url = chrome.runtime.getURL(OFFSCREEN_URL);
  const ctx = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url] });
  if (ctx.length) return;
  if (creatingOffscreen) return creatingOffscreen;
  creatingOffscreen = chrome.offscreen.createDocument({
    url: OFFSCREEN_URL, reasons: ["BLOBS"], justification: "Stitch full-page segments, crop regions, and generate local PNG/PDF exports."
  }).catch((e) => {
    if (!String(e && e.message).includes("single offscreen")) throw e;
  }).finally(() => { creatingOffscreen = null; });
  return creatingOffscreen;
}
const warmUp = () => ensureOffscreenDocument().catch((e) => console.warn("Offscreen:", e));
chrome.runtime.onInstalled.addListener(warmUp);
chrome.runtime.onStartup.addListener(warmUp);
warmUp();

function baseFilename(url) {
  let host = "page";
  try { host = new URL(url).hostname.replace(/[^a-z0-9.-]/gi, "_") || "page"; } catch (_) {}
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return "screenshot-" + host + "-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

async function deliverOutput({ dataUrl, baseName, format, annotate }) {
  if (annotate) {
    pendingEditorCapture = { dataUrl, baseName };
    await chrome.tabs.create({ url: chrome.runtime.getURL("editor.html") });
    return;
  }
  const ext = format === "pdf" ? "pdf" : "png";
  await chrome.downloads.download({ url: dataUrl, filename: baseName + "." + ext, saveAs: false });
}

async function runRegionCapture({ tabId, windowId, url, format, annotate }) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
  const sel = await toContent(tabId, { type: "START_REGION_SELECT" });
  if (!sel || sel.canceled || !sel.rect) {
    await badge(tabId, "");
    return;
  }
  await badge(tabId, "...", "#1a73e8");
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  await ensureOffscreenDocument();
  if (format === "pdf" && !annotate) await badge(tabId, "PDF", "#1a73e8");
  const out = await toOffscreen({
    type: "CROP_IMAGE",
    dataUrl,
    rect: sel.rect,
    format: annotate ? "png" : format
  });
  if (!out || !out.dataUrl) throw new Error((out && out.error) || "Crop failed");
  await deliverOutput({ dataUrl: out.dataUrl, baseName: baseFilename(url), format, annotate });
  await badge(tabId, "OK", "#188038");
  clearBadgeLater(tabId);
}

async function runFullCapture({ tabId, windowId, url, format, annotate }) {
  let cleaned = false;
  await badge(tabId, "...", "#1a73e8");
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    const m = await toContent(tabId, { type: "PREPARE" });
    await ensureOffscreenDocument();
    const init = await toOffscreen({ type: "INIT_CANVAS", width: m.innerWidth, height: m.scrollHeight, dpr: m.devicePixelRatio });
    if (!init || !init.ok) throw new Error("INIT_CANVAS failed");

    const positions = [];
    for (let y = 0; y < m.scrollHeight; y += m.innerHeight) positions.push(y);
    const total = positions.length;
    await toContent(tabId, { type: "OVERLAY_UPDATE", done: 0, total });

    let lastCapture = 0, lastPreview = null;
    for (let i = 0; i < total; i++) {
      const expectedY = positions[i];
      const res = await toContent(tabId, { type: "SCROLL_TO", y: expectedY });
      if (res && res.error) throw new Error(res.error);
      const actualY = res && typeof res.actualY === "number" ? res.actualY : expectedY;
      const wait = MIN_CAPTURE_INTERVAL - (Date.now() - lastCapture);
      if (wait > 0) await sleep(wait);

      await toContent(tabId, { type: "SET_OVERLAY_VISIBLE", visible: false });
      let dataUrl;
      try {
        dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
      } finally {
        lastCapture = Date.now();
        await toContent(tabId, { type: "SET_OVERLAY_VISIBLE", visible: true });
      }

      const cropTop = Math.max(0, expectedY - actualY);
      const r = await toOffscreen({ type: "DRAW_SEGMENT", dataUrl, y: expectedY, actualScrollY: actualY, cropTop, isLast: i === total - 1 });
      lastPreview = (r && r.preview) || dataUrl;
      await toContent(tabId, { type: "OVERLAY_UPDATE", done: i + 1, total, preview: lastPreview });
      if (r && r.stop) break;
    }

    if (format === "pdf" && !annotate) {
      await toContent(tabId, { type: "OVERLAY_UPDATE", done: total, total, label: "Generating PDF...", preview: lastPreview });
      await badge(tabId, "PDF", "#1a73e8");
    }
    const out = await toOffscreen({ type: "EXPORT_IMAGE", format: annotate ? "png" : format });
    if (!out || !out.dataUrl) throw new Error((out && out.error) || "Export failed");
    await toContent(tabId, { type: "OVERLAY_UPDATE", done: total, total, label: "Capture complete", preview: lastPreview });
    await sleep(500);
    // Remove the overlay and restore the page BEFORE downloading or opening the editor.
    await toContent(tabId, { type: "CLEANUP" });
    cleaned = true;
    await deliverOutput({ dataUrl: out.dataUrl, baseName: baseFilename(url), format, annotate });
    if (out.truncated) console.warn("Page truncated at 32,000 px");
    await badge(tabId, "OK", "#188038");
  } finally {
    if (!cleaned) { try { await toContent(tabId, { type: "CLEANUP" }); } catch (_) {} }
    clearBadgeLater(tabId);
  }
}

async function runCapture(req) {
  if (busy) return;
  busy = true;
  try {
    if (req.mode === "region") await runRegionCapture(req);
    else await runFullCapture(req);
  } catch (e) {
    if (isTabNavigationError(e)) {
      await badge(req.tabId, "");
    } else {
      console.error("Capture failed:", e);
      await badge(req.tabId, "ERR", "#d93025");
      clearBadgeLater(req.tabId);
    }
  } finally {
    busy = false;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (!msg || msg.target !== "background") return;

  if (msg.type === "START_CAPTURE") {
    if (!msg.tabId || !msg.url || RESTRICTED.some((r) => r.test(msg.url))) {
      if (msg.tabId) { badge(msg.tabId, "ERR", "#d93025"); clearBadgeLater(msg.tabId); }
      send({ error: "This page cannot be captured." });
      return;
    }
    if (busy) {
      send({ error: "A capture is already in progress." });
      return;
    }
    send({ ok: true });
    runCapture(msg);
    return;
  }

  if (msg.type === "GET_EDITOR_IMAGE") {
    if (!pendingEditorCapture) send({ error: "No pending capture." });
    else send(pendingEditorCapture);
    return;
  }

  if (msg.type === "EDITOR_DOWNLOAD") {
    (async () => {
      try {
        let finalUrl = msg.dataUrl;
        const ext = msg.format === "pdf" ? "pdf" : "png";
        if (ext === "pdf") {
          await ensureOffscreenDocument();
          const pdfRes = await toOffscreen({ type: "DATAURL_TO_PDF", dataUrl: msg.dataUrl });
          if (!pdfRes || !pdfRes.dataUrl) throw new Error((pdfRes && pdfRes.error) || "PDF conversion failed");
          finalUrl = pdfRes.dataUrl;
        }
        const name = (msg.baseName || "screenshot") + "." + ext;
        await chrome.downloads.download({ url: finalUrl, filename: name, saveAs: false });
        send({ ok: true });
      } catch (e) {
        send({ error: String((e && e.message) || e) });
      }
    })();
    return true;
  }
});

// Keyboard shortcuts: invoking a command grants activeTab on the active tab.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "capture-full" && command !== "capture-region") return;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;
    if (!tab.url || RESTRICTED.some((r) => r.test(tab.url))) {
      await badge(tab.id, "ERR", "#d93025");
      clearBadgeLater(tab.id);
      return;
    }
    if (busy) return;
    let format = "png", annotate = false;
    try {
      await ensureOffscreenDocument();
      const prefs = await toOffscreen({ type: "GET_PREFS" });
      if (prefs && prefs.format === "pdf") format = "pdf";
      if (prefs && prefs.annotate) annotate = true;
    } catch (_) {}
    runCapture({ tabId: tab.id, windowId: tab.windowId, url: tab.url, mode: command === "capture-region" ? "region" : "full", format, annotate });
  } catch (e) {
    console.warn("Shortcut ignored:", e);
  }
});

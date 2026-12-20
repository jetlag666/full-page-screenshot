const STORAGE_FMT = "fps_format";
const STORAGE_ANNOTATE = "fps_annotate";

let format = "png";
const fmtButtons = document.querySelectorAll(".seg button");
const chkAnnotate = document.getElementById("chk-annotate");
const errEl = document.getElementById("err");

function applyFormat(value) {
  format = value === "pdf" ? "pdf" : "png";
  for (const b of fmtButtons) {
    b.classList.toggle("active", b.dataset.fmt === format);
  }
}

try {
  const savedFmt = localStorage.getItem(STORAGE_FMT);
  if (savedFmt === "png" || savedFmt === "pdf") applyFormat(savedFmt);
  const savedAnnotate = localStorage.getItem(STORAGE_ANNOTATE);
  if (savedAnnotate === "1" || savedAnnotate === "0") {
    chkAnnotate.checked = savedAnnotate === "1";
  }
} catch (_) { /* storage unavailable */ }

for (const btn of fmtButtons) {
  btn.addEventListener("click", () => {
    applyFormat(btn.dataset.fmt);
    try { localStorage.setItem(STORAGE_FMT, format); } catch (_) {}
  });
}

chkAnnotate.addEventListener("change", () => {
  try { localStorage.setItem(STORAGE_ANNOTATE, chkAnnotate.checked ? "1" : "0"); } catch (_) {}
});

async function start(mode) {
  errEl.style.display = "none";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) throw new Error("No active tab.");
    const res = await chrome.runtime.sendMessage({
      target: "background",
      type: "START_CAPTURE",
      tabId: tab.id,
      windowId: tab.windowId,
      url: tab.url || "",
      mode,
      format,
      annotate: chkAnnotate.checked
    });
    if (res && res.error) {
      errEl.textContent = res.error;
      errEl.style.display = "block";
      return;
    }
    window.close();
  } catch (e) {
    errEl.textContent = String((e && e.message) || e);
    errEl.style.display = "block";
  }
}

document.getElementById("btn-full").addEventListener("click", () => start("full"));
document.getElementById("btn-region").addEventListener("click", () => start("region"));

// Active shortcuts: show the key actually bound by the browser.
async function showShortcuts() {
  try {
    const cmds = await chrome.commands.getAll();
    const map = { "capture-full": "kbd-full", "capture-region": "kbd-region" };
    for (const c of cmds) {
      const el = document.getElementById(map[c.name]);
      if (!el) continue;
      if (c.shortcut) { el.textContent = c.shortcut; el.classList.remove("unset"); }
      else { el.textContent = "Not set"; el.classList.add("unset"); }
    }
  } catch (_) { /* keep the default labels */ }
}
showShortcuts();

document.getElementById("lnk-shortcuts").addEventListener("click", () => {
  const scheme = navigator.brave ? "brave" : "chrome";
  chrome.tabs.create({ url: scheme + "://extensions/shortcuts" }).catch(() => {});
});

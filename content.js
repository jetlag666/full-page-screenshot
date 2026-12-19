(() => {
  if (window.__fullPageScreenshotLoaded) return;
  window.__fullPageScreenshotLoaded = true;

  const OVERLAY_ID = "__fps-overlay-host";
  const REGION_ID = "__fps-region-host";
  const SCROLLBAR_STYLE_ID = "__fps-hide-scrollbar";
  let overlay = null, saved = null;
  const hidden = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const twoFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  function metrics() {
    const b = document.body, e = document.documentElement;
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollHeight: Math.max(b ? b.scrollHeight : 0, e.scrollHeight, b ? b.offsetHeight : 0, e.offsetHeight),
      devicePixelRatio: window.devicePixelRatio || 1
    };
  }
  function pageBackground() {
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const c = getComputedStyle(el).backgroundColor;
      if (c && c !== "transparent" && !/rgba\(.*,\s*0\)$/.test(c)) return c;
    }
    return "#121216";
  }

  // ---- Full-screen overlay (closed Shadow DOM on <html>) ----
  function ensureOverlay() {
    if (overlay) return overlay;
    const host = document.createElement("div");
    host.id = OVERLAY_ID;
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;display:flex;opacity:0;transition:opacity 150ms ease;";
    host.style.background = pageBackground();
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = "<style>" +
      ":host{all:initial}" +
      ".wrap{position:absolute;inset:0;display:flex;align-items:flex-start;justify-content:center;padding-top:24px}" +
      ".pill{display:flex;align-items:center;gap:13px;padding:10px 13px;min-width:320px;border-radius:10px;background:#161616;color:#f2f2f0;border:1px solid rgba(255,255,255,0.14);box-shadow:0 12px 32px rgba(0,0,0,0.46),0 2px 6px rgba(0,0,0,0.28);font:500 12.5px/1.25 -apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;-webkit-font-smoothing:antialiased}" +
      ".thumb{width:96px;height:60px;flex-shrink:0;border-radius:5px;overflow:hidden;background:#202020;border:1px solid rgba(255,255,255,0.28);display:flex;align-items:center;justify-content:center;position:relative}" +
      ".ph{font-size:10px;font-weight:500;color:rgba(255,255,255,0.4)}" +
      ".thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none;filter:brightness(1.12) contrast(1.06)}" +
      ".thumb.has img{display:block}.thumb.has .ph{display:none}" +
      ".col{flex:1;display:flex;flex-direction:column;gap:9px;min-width:0}" +
      ".row{display:flex;align-items:center;justify-content:space-between;gap:12px;white-space:nowrap}" +
      ".lbl{display:inline-flex;align-items:center;gap:7px;min-width:0}" +
      ".dot{width:6px;height:6px;border-radius:50%;background:#d94826;flex-shrink:0}" +
      ".pct{font-variant-numeric:tabular-nums;font-size:12px;color:#a3a39e}" +
      ".track{height:3px;background:rgba(255,255,255,0.14);border-radius:999px;overflow:hidden}" +
      ".bar{height:100%;width:0;background:#f2f2f0;border-radius:999px;transition:width .28s ease}" +
      "</style><div class='wrap'><div class='pill'><div class='thumb'><span class='ph'>Preview</span><img decoding='sync' alt=''></div><div class='col'><div class='row'><span class='lbl'><span class='dot'></span><span class='seg'>Preparing...</span></span><span class='pct'>0 %</span></div><div class='track'><div class='bar'></div></div></div></div></div>";
    document.documentElement.appendChild(host);
    overlay = { host, img: root.querySelector("img"), thumb: root.querySelector(".thumb"), seg: root.querySelector(".seg"), pct: root.querySelector(".pct"), bar: root.querySelector(".bar") };
    host.getBoundingClientRect();
    host.style.opacity = "1";
    return overlay;
  }
  function updateOverlay({ done, total, preview, label }) {
    const o = ensureOverlay();
    const pct = total ? Math.round((done / total) * 100) : 0;
    o.bar.style.width = pct + "%";
    o.pct.textContent = pct + " %";
    o.seg.textContent = label || ("Capturing · Segment " + Math.min(done < total ? done + 1 : done, total) + " / " + total);
    if (preview) { o.img.src = preview; o.thumb.classList.add("has"); }
  }
  async function setOverlayVisible(v) {
    if (overlay) overlay.host.style.setProperty("display", v ? "flex" : "none", "important");
    await twoFrames();
  }
  async function removeOverlay() {
    if (!overlay) return;
    const { host } = overlay;
    overlay = null;
    host.style.setProperty("display", "flex", "important");
    host.style.transition = "opacity 180ms ease";
    host.style.opacity = "0";
    await sleep(190);
    host.remove();
  }

  // ---- Preparation / full-page scrolling ----
  function preloadLazy() {
    for (const img of document.images) if (!img.complete && img.loading === "lazy") img.loading = "eager";
  }
  async function prepare() {
    ensureOverlay();
    await sleep(160);
    if (!saved) {
      saved = { x: window.scrollX, y: window.scrollY, behavior: document.documentElement.style.scrollBehavior };
      document.documentElement.style.scrollBehavior = "auto";
      const st = document.createElement("style");
      st.id = SCROLLBAR_STYLE_ID;
      st.textContent = "html,body{scrollbar-width:none!important;-ms-overflow-style:none!important}*::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}";
      (document.head || document.documentElement).appendChild(st);
    }
    preloadLazy();
    await twoFrames();
    return metrics();
  }
  function hideFixed() {
    if (hidden.length) return;
    for (const el of document.querySelectorAll("body *")) {
      if (el.id === OVERLAY_ID || el.id === REGION_ID) continue;
      const pos = getComputedStyle(el).position;
      if (pos === "fixed" || pos === "sticky") {
        hidden.push([el, el.style.getPropertyValue("visibility"), el.style.getPropertyPriority("visibility")]);
        el.style.setProperty("visibility", "hidden", "important");
      }
    }
  }
  function waitImages(timeout) {
    const vh = window.innerHeight;
    const imgs = [...document.images].filter((img) => {
      const r = img.getBoundingClientRect();
      return r.bottom > 0 && r.top < vh && !img.complete;
    });
    if (!imgs.length) return Promise.resolve();
    const all = Promise.all(imgs.map((img) => new Promise((res) => {
      img.addEventListener("load", () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(res), { once: true });
      img.addEventListener("error", res, { once: true });
    })));
    return Promise.race([all, sleep(timeout)]);
  }
  async function scrollToY(y) {
    window.scrollTo(0, y);
    await twoFrames();
    const actualY = Math.round(window.scrollY);
    if (actualY > 0) hideFixed();
    await sleep(400);
    await waitImages(1100);
    await twoFrames();
    return { actualY };
  }
  async function cleanup() {
    for (const [el, v, p] of hidden.splice(0)) {
      if (v) el.style.setProperty("visibility", v, p); else el.style.removeProperty("visibility");
    }
    const st = document.getElementById(SCROLLBAR_STYLE_ID);
    if (st) st.remove();
    if (saved) {
      window.scrollTo(saved.x, saved.y);
      document.documentElement.style.scrollBehavior = saved.behavior;
      saved = null;
    }
    await twoFrames();
    await removeOverlay();
  }

  // ---- Mouse region selection (movable & resizable) ----
  function startRegionSelect() {
    const existing = document.getElementById(REGION_ID);
    if (existing) existing.remove();

    return new Promise((resolve) => {
      const host = document.createElement("div");
      host.id = REGION_ID;
      host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;user-select:none;";
      const root = host.attachShadow({ mode: "closed" });
      root.innerHTML = "<style>" +
        ":host{all:initial}" +
        ".bg{position:fixed;inset:0;background:rgba(0,0,0,0.48);cursor:crosshair;font:500 12px/1.2 -apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;-webkit-font-smoothing:antialiased}" +
        ".bg.has{background:transparent}" +
        ".hint{position:fixed;top:20px;left:50%;transform:translateX(-50%);background:#161616;color:#f2f2f0;padding:7px 13px;border-radius:8px;border:1px solid rgba(255,255,255,0.14);box-shadow:0 10px 28px rgba(0,0,0,0.45);pointer-events:none;white-space:nowrap}" +
        ".bg.has .hint{display:none}" +
        ".box{position:fixed;display:none;border:1px solid #ffffff;box-shadow:0 0 0 1px rgba(0,0,0,0.45),0 0 0 99999px rgba(0,0,0,0.5);cursor:move;box-sizing:border-box}" +
        ".bg.has .box{display:block}" +
        ".h{position:absolute;width:8px;height:8px;background:#ffffff;border:1px solid #161616;border-radius:1px;box-sizing:border-box}" +
        ".h[data-d='nw']{top:-4px;left:-4px;cursor:nwse-resize}.h[data-d='n']{top:-4px;left:calc(50% - 4px);cursor:ns-resize}.h[data-d='ne']{top:-4px;right:-4px;cursor:nesw-resize}" +
        ".h[data-d='e']{top:calc(50% - 4px);right:-4px;cursor:ew-resize}.h[data-d='se']{bottom:-4px;right:-4px;cursor:nwse-resize}.h[data-d='s']{bottom:-4px;left:calc(50% - 4px);cursor:ns-resize}" +
        ".h[data-d='sw']{bottom:-4px;left:-4px;cursor:nesw-resize}.h[data-d='w']{top:calc(50% - 4px);left:-4px;cursor:ew-resize}" +
        ".dim{position:fixed;display:none;background:#161616;color:#f2f2f0;padding:4px 7px;border-radius:5px;border:1px solid rgba(255,255,255,0.14);font:500 11px/1 ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-variant-numeric:tabular-nums;pointer-events:none;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.35)}" +
        ".bar{position:fixed;display:none;gap:5px;padding:5px;background:#161616;border:1px solid rgba(255,255,255,0.14);border-radius:9px;box-shadow:0 10px 28px rgba(0,0,0,0.5)}" +
        ".bar button{border:0;border-radius:6px;padding:6px 11px;font:600 12px/1 -apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;cursor:pointer;transition:background 110ms ease,color 110ms ease}" +
        ".ok{background:#f2f2f0;color:#141414}.ok:hover{background:#ffffff}" +
        ".no{background:transparent;color:#b8b8b2;font-weight:500}.no:hover{background:rgba(255,255,255,0.08);color:#f2f2f0}" +
        "</style>" +
        "<div class='bg'>" +
          "<div class='hint'>Click and drag to select an area · Esc to cancel</div>" +
          "<div class='box'>" +
            "<div class='h' data-d='nw'></div><div class='h' data-d='n'></div><div class='h' data-d='ne'></div>" +
            "<div class='h' data-d='e'></div><div class='h' data-d='se'></div><div class='h' data-d='s'></div>" +
            "<div class='h' data-d='sw'></div><div class='h' data-d='w'></div>" +
          "</div>" +
          "<div class='dim'></div>" +
          "<div class='bar'><button type='button' class='ok'>Capture</button><button type='button' class='no'>Cancel</button></div>" +
        "</div>";
      document.documentElement.appendChild(host);

      const bg = root.querySelector(".bg");
      const box = root.querySelector(".box");
      const dim = root.querySelector(".dim");
      const bar = root.querySelector(".bar");
      const btnOk = root.querySelector(".ok");
      const btnNo = root.querySelector(".no");

      let rect = null; // { x, y, width, height }
      let mode = null; // "draw" | "move" | handle dir
      let startX = 0, startY = 0, orig = null;

      function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

      function render() {
        const has = rect && rect.width >= 8 && rect.height >= 8;
        bg.classList.toggle("has", !!has);
        if (!has) { dim.style.display = "none"; bar.style.display = "none"; return; }
        box.style.left = rect.x + "px";
        box.style.top = rect.y + "px";
        box.style.width = rect.width + "px";
        box.style.height = rect.height + "px";

        dim.textContent = Math.round(rect.width) + " × " + Math.round(rect.height) + " px";
        dim.style.display = "block";
        dim.style.left = clamp(rect.x, 8, window.innerWidth - 110) + "px";
        dim.style.top = (rect.y >= 30 ? rect.y - 26 : rect.y + 8) + "px";

        if (mode === "draw") {
          bar.style.display = "none";
        } else {
          bar.style.display = "flex";
          const barW = 166, barH = 40;
          const bx = clamp(rect.x + rect.width - barW, 8, window.innerWidth - barW - 8);
          const by = rect.y + rect.height + barH + 10 <= window.innerHeight
            ? rect.y + rect.height + 8
            : Math.max(8, rect.y - barH - 8);
          bar.style.left = bx + "px";
          bar.style.top = by + "px";
        }
      }

      let activePointerId = null;

      async function finish(canceled) {
        window.removeEventListener("keydown", onKey, true);
        window.removeEventListener("pointermove", onMove, true);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", onUp, true);
        window.removeEventListener("blur", onUp, true);
        host.remove();
        await twoFrames();
        if (canceled || !rect || rect.width < 8 || rect.height < 8) {
          resolve({ canceled: true });
        } else {
          resolve({
            ok: true,
            rect: {
              x: Math.round(rect.x),
              y: Math.round(rect.y),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
              dpr: window.devicePixelRatio || 1
            }
          });
        }
      }

      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); finish(true); }
        else if (e.key === "Enter" && rect && rect.width >= 8 && rect.height >= 8) { e.preventDefault(); finish(false); }
      }

      function onMove(e) {
        if (!mode) return;
        if (e.buttons === 0) { onUp(); return; }
        const vw = window.innerWidth, vh = window.innerHeight;
        const cx = clamp(e.clientX, 0, vw), cy = clamp(e.clientY, 0, vh);
        if (mode === "draw") {
          const x = Math.min(startX, cx), y = Math.min(startY, cy);
          rect = { x, y, width: Math.abs(cx - startX), height: Math.abs(cy - startY) };
        } else if (mode === "move") {
          const nx = clamp(orig.x + (e.clientX - startX), 0, vw - orig.width);
          const ny = clamp(orig.y + (e.clientY - startY), 0, vh - orig.height);
          rect = { x: nx, y: ny, width: orig.width, height: orig.height };
        } else {
          let x1 = orig.x, y1 = orig.y, x2 = orig.x + orig.width, y2 = orig.y + orig.height;
          if (mode.includes("w")) x1 = clamp(cx, 0, x2 - 16);
          if (mode.includes("e")) x2 = clamp(cx, x1 + 16, vw);
          if (mode.includes("n")) y1 = clamp(cy, 0, y2 - 16);
          if (mode.includes("s")) y2 = clamp(cy, y1 + 16, vh);
          rect = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
        }
        render();
      }

      function onUp() {
        if (activePointerId !== null) {
          try { bg.releasePointerCapture(activePointerId); } catch (_) {}
          activePointerId = null;
        }
        if (!mode) return;
        mode = null;
        if (rect && (rect.width < 8 || rect.height < 8)) rect = null;
        render();
      }

      bg.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        if (e.target === btnOk || e.target === btnNo || bar.contains(e.target)) return;
        e.preventDefault();
        activePointerId = e.pointerId;
        try { bg.setPointerCapture(e.pointerId); } catch (_) {}
        startX = e.clientX;
        startY = e.clientY;
        const dir = e.target && e.target.dataset && e.target.dataset.d;
        if (dir && rect) {
          mode = dir;
          orig = { ...rect };
        } else if (e.target === box && rect) {
          mode = "move";
          orig = { ...rect };
        } else {
          mode = "draw";
          rect = { x: startX, y: startY, width: 0, height: 0 };
        }
        render();
      });

      btnOk.addEventListener("click", () => finish(false));
      btnNo.addEventListener("click", () => finish(true));
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerup", onUp, true);
      window.addEventListener("pointercancel", onUp, true);
      window.addEventListener("blur", onUp, true);
    });
  }

  chrome.runtime.onMessage.addListener((msg, _s, send) => {
    if (!msg || msg.target !== "content") return;
    const reply = (p) => { p.then(send, (e) => send({ error: String(e) })); return true; };
    switch (msg.type) {
      case "PREPARE": return reply(prepare());
      case "SCROLL_TO": return reply(scrollToY(msg.y));
      case "SET_OVERLAY_VISIBLE": return reply(setOverlayVisible(!!msg.visible).then(() => ({ ok: true })));
      case "OVERLAY_UPDATE": updateOverlay(msg); send({ ok: true }); return;
      case "CLEANUP": return reply(cleanup().then(() => ({ ok: true })));
      case "START_REGION_SELECT": return reply(startRegionSelect());
    }
  });
})();

const MAX_HEIGHT = 32000;
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
let dpr = 1, truncated = false;

const thumb = document.createElement("canvas");
thumb.width = 192; thumb.height = 120;
const tctx = thumb.getContext("2d");

const loadImage = (src) => new Promise((res, rej) => {
  const i = new Image();
  i.onload = () => res(i);
  i.onerror = rej;
  i.src = src;
});

function makePreview(img) {
  const s = Math.max(thumb.width / img.width, thumb.height / img.height);
  const w = thumb.width / s, h = thumb.height / s;
  tctx.drawImage(img, (img.width - w) / 2, 0, w, h, 0, 0, thumb.width, thumb.height);
  return thumb.toDataURL("image/jpeg", 0.78);
}

function exportCanvas(format) {
  const width = canvas.width, height = canvas.height;
  let dataUrl;
  if (format === "pdf") {
    const jpegUrl = canvas.toDataURL("image/jpeg", 0.92);
    dataUrl = PdfWriter.jpegDataUrlToPdfDataUrl(jpegUrl, width, height);
  } else {
    dataUrl = canvas.toDataURL("image/png");
  }
  canvas.width = 1; canvas.height = 1;
  return { dataUrl, width, height };
}

async function drawSegment({ dataUrl, y, cropTop }) {
  const img = await loadImage(dataUrl);
  const preview = makePreview(img);
  const crop = Math.round((cropTop || 0) * dpr);
  const destY = Math.round(y * dpr);
  if (destY >= canvas.height) return { ok: true, stop: true, preview };
  const h = Math.min(img.height - crop, canvas.height - destY);
  if (h > 0) ctx.drawImage(img, 0, crop, img.width, h, 0, destY, img.width, h);
  return { ok: true, stop: destY + h >= canvas.height, preview };
}

async function cropImage({ dataUrl, rect, format }) {
  const img = await loadImage(dataUrl);
  const r = rect.dpr || 1;
  const sx = Math.max(0, Math.min(img.width - 1, Math.round(rect.x * r)));
  const sy = Math.max(0, Math.min(img.height - 1, Math.round(rect.y * r)));
  const sw = Math.max(1, Math.min(img.width - sx, Math.round(rect.width * r)));
  const sh = Math.max(1, Math.min(img.height - sy, Math.round(rect.height * r)));
  canvas.width = sw;
  canvas.height = sh;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return exportCanvas(format === "pdf" ? "pdf" : "png");
}

async function dataUrlToPdf({ dataUrl }) {
  const img = await loadImage(dataUrl);
  canvas.width = img.width;
  canvas.height = img.height;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, img.width, img.height);
  ctx.drawImage(img, 0, 0);
  return exportCanvas("pdf");
}

chrome.runtime.onMessage.addListener((msg, _s, send) => {
  if (!msg || msg.target !== "offscreen") return;
  if (msg.type === "GET_PREFS") {
    let format = "png", annotate = false;
    try {
      if (localStorage.getItem("fps_format") === "pdf") format = "pdf";
      if (localStorage.getItem("fps_annotate") === "1") annotate = true;
    } catch (_) {}
    send({ format, annotate });
    return;
  }
  if (msg.type === "INIT_CANVAS") {
    dpr = msg.dpr || 1;
    const fullH = Math.round(msg.height * dpr);
    truncated = fullH > MAX_HEIGHT;
    canvas.width = Math.round(msg.width * dpr);
    canvas.height = Math.min(fullH, MAX_HEIGHT);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    send({ ok: true, truncated });
    return;
  }
  if (msg.type === "DRAW_SEGMENT") {
    drawSegment(msg).then(send, (e) => send({ ok: false, error: String(e) }));
    return true;
  }
  if (msg.type === "EXPORT_IMAGE") {
    try {
      const res = exportCanvas(msg.format === "pdf" ? "pdf" : "png");
      send({ ...res, truncated });
    } catch (e) { send({ error: String(e) }); }
    return;
  }
  if (msg.type === "CROP_IMAGE") {
    cropImage(msg).then(send, (e) => send({ error: String(e) }));
    return true;
  }
  if (msg.type === "DATAURL_TO_PDF") {
    dataUrlToPdf(msg).then(send, (e) => send({ error: String(e) }));
    return true;
  }
});

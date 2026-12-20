const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const stage = document.getElementById("stage");
const statusEl = document.getElementById("status");
const btnBlur = document.getElementById("tool-blur");
const btnMask = document.getElementById("tool-mask");
const sizeInput = document.getElementById("brush-size");
const sizeVal = document.getElementById("brush-val");
const brushDot = document.getElementById("brush-dot");
const btnUndo = document.getElementById("btn-undo");
const btnReset = document.getElementById("btn-reset");
const btnCopy = document.getElementById("btn-copy");
const btnPng = document.getElementById("btn-png");
const btnPdf = document.getElementById("btn-pdf");

const MAX_UNDO = 20;
let tool = "blur";
let brushSize = 32;
let baseName = "screenshot";
let origCanvas = null;
let blurPattern = null;
let undoStack = [];
let drawing = false;
let lastPt = null;

function setStatus(msg, clearMs = 0) {
  statusEl.textContent = msg;
  if (clearMs > 0) setTimeout(() => { if (statusEl.textContent === msg) statusEl.textContent = ""; }, clearMs);
}

function updateUndoBtn() { btnUndo.disabled = undoStack.length === 0; }

function pushUndo() {
  undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (undoStack.length > MAX_UNDO) undoStack.shift();
  updateUndoBtn();
}

function undo() {
  if (!undoStack.length) return;
  ctx.putImageData(undoStack.pop(), 0, 0);
  updateUndoBtn();
}

function resetCanvas() {
  if (!origCanvas) return;
  pushUndo();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(origCanvas, 0, 0);
}

function getPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
    scale: canvas.width / r.width
  };
}

function strokeDot(pt) {
  const radius = (brushSize * Math.max(1, pt.scale)) / 2;
  ctx.save();
  ctx.fillStyle = tool === "blur" && blurPattern ? blurPattern : "#0f1117";
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function strokeSegment(a, b) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = brushSize * Math.max(1, b.scale);
  ctx.strokeStyle = tool === "blur" && blurPattern ? blurPattern : "#0f1117";
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || !origCanvas) return;
  canvas.setPointerCapture(e.pointerId);
  pushUndo();
  drawing = true;
  lastPt = getPos(e);
  strokeDot(lastPt);
});

canvas.addEventListener("pointermove", (e) => {
  if (!drawing) return;
  const pt = getPos(e);
  strokeSegment(lastPt, pt);
  lastPt = pt;
});

function stopDraw() { drawing = false; lastPt = null; }
canvas.addEventListener("pointerup", stopDraw);
canvas.addEventListener("pointercancel", stopDraw);

btnBlur.addEventListener("click", () => {
  tool = "blur";
  btnBlur.classList.add("active");
  btnMask.classList.remove("active");
});
btnMask.addEventListener("click", () => {
  tool = "mask";
  btnMask.classList.add("active");
  btnBlur.classList.remove("active");
});
function syncBrushDot() {
  if (!brushDot) return;
  const d = Math.round(6 + ((brushSize - 14) / (72 - 14)) * 12);
  brushDot.style.width = d + "px";
  brushDot.style.height = d + "px";
}
syncBrushDot();
sizeInput.addEventListener("input", () => {
  brushSize = Number(sizeInput.value);
  sizeVal.textContent = brushSize + " px";
  syncBrushDot();
});
btnUndo.addEventListener("click", undo);
btnReset.addEventListener("click", resetCanvas);

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && key === "z") {
    e.preventDefault();
    undo();
  } else if ((e.ctrlKey || e.metaKey) && key === "c" && !window.getSelection().toString()) {
    e.preventDefault();
    copyToClipboard();
  }
});

async function copyToClipboard() {
  if (!origCanvas) return;
  btnCopy.disabled = true;
  setStatus("Copying...");
  try {
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))), "image/png");
    });
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    setStatus("Copied to clipboard", 2500);
  } catch (e) {
    setStatus("Copy failed: " + ((e && e.message) || e), 4000);
  } finally {
    btnCopy.disabled = false;
  }
}

async function download(format) {
  if (!origCanvas) return;
  btnPng.disabled = true;
  btnPdf.disabled = true;
  setStatus(format === "pdf" ? "Generating PDF..." : "Generating PNG...");
  try {
    const dataUrl = canvas.toDataURL("image/png");
    const res = await chrome.runtime.sendMessage({
      target: "background",
      type: "EDITOR_DOWNLOAD",
      dataUrl,
      format,
      baseName
    });
    if (res && res.error) throw new Error(res.error);
    setStatus(format === "pdf" ? "PDF saved" : "PNG saved", 2500);
  } catch (e) {
    setStatus("Error: " + ((e && e.message) || e), 4000);
  } finally {
    btnPng.disabled = false;
    btnPdf.disabled = false;
  }
}

btnCopy.addEventListener("click", copyToClipboard);
btnPng.addEventListener("click", () => download("png"));
btnPdf.addEventListener("click", () => download("pdf"));

async function init() {
  const res = await chrome.runtime.sendMessage({ target: "background", type: "GET_EDITOR_IMAGE" });
  if (!res || res.error || !res.dataUrl) {
    stage.innerHTML = "<div class='empty'>No capture available. Start a capture from the extension icon.</div>";
    return;
  }
  baseName = res.baseName || "screenshot";
  const img = new Image();
  img.onload = () => {
    canvas.width = img.width;
    canvas.height = img.height;
    ctx.drawImage(img, 0, 0);

    origCanvas = document.createElement("canvas");
    origCanvas.width = img.width;
    origCanvas.height = img.height;
    origCanvas.getContext("2d").drawImage(img, 0, 0);

    // Pre-blurred copy for a smooth, true blur brush.
    const blurCanvas = document.createElement("canvas");
    blurCanvas.width = img.width;
    blurCanvas.height = img.height;
    const bctx = blurCanvas.getContext("2d");
    bctx.drawImage(origCanvas, 0, 0); // avoids transparent edges
    bctx.filter = "blur(12px)";
    bctx.drawImage(origCanvas, 0, 0);
    blurPattern = ctx.createPattern(blurCanvas, "no-repeat");
  };
  img.src = res.dataUrl;
}

init();

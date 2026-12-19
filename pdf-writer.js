// Standalone PDF 1.4 writer (100% local, zero dependencies) that embeds a JPEG.
(function (root) {
  const MAX_PT = 14400; // PDF 1.4 limit (200 inches)

  function asciiBytes(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function base64ToBytes(b64) {
    if (typeof atob === "function") {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(b64, "base64"));
  }

  function bytesToBase64(bytes) {
    if (typeof btoa === "function") {
      const CHUNK = 0x8000;
      let bin = "";
      for (let i = 0; i < bytes.length; i += CHUNK) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
      }
      return btoa(bin);
    }
    return Buffer.from(bytes).toString("base64");
  }

  function jpegBytesToPdfBytes(jpegBytes, pxWidth, pxHeight) {
    const w = Math.max(1, Math.round(pxWidth));
    const h = Math.max(1, Math.round(pxHeight));
    let wPt = (w * 72) / 96;
    let hPt = (h * 72) / 96;
    if (wPt > MAX_PT || hPt > MAX_PT) {
      const scale = MAX_PT / Math.max(wPt, hPt);
      wPt *= scale;
      hPt *= scale;
    }
    const wStr = Number(wPt.toFixed(2)).toString();
    const hStr = Number(hPt.toFixed(2)).toString();

    const parts = [];
    let offset = 0;
    const push = (arr) => { parts.push(arr); offset += arr.length; };
    const pushStr = (s) => push(asciiBytes(s));

    // PDF 1.4 header + binary comment
    pushStr("%PDF-1.4\n");
    push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    const offsets = [0];
    const startObj = (n) => { offsets[n] = offset; pushStr(n + " 0 obj\n"); };

    startObj(1);
    pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    startObj(2);
    pushStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

    startObj(3);
    pushStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + wStr + " " + hStr + "] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n");

    startObj(4);
    pushStr("<< /Type /XObject /Subtype /Image /Width " + w + " /Height " + h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + jpegBytes.length + " >>\nstream\n");
    push(jpegBytes);
    pushStr("\nendstream\nendobj\n");

    const contentStream = "q\n" + wStr + " 0 0 " + hStr + " 0 0 cm\n/Im0 Do\nQ\n";
    startObj(5);
    pushStr("<< /Length " + contentStream.length + " >>\nstream\n" + contentStream + "endstream\nendobj\n");

    const xrefOffset = offset;
    pushStr("xref\n0 6\n0000000000 65535 f \n");
    for (let i = 1; i <= 5; i++) {
      pushStr(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
    }
    pushStr("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF\n");

    const out = new Uint8Array(offset);
    let pos = 0;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    return out;
  }

  function jpegDataUrlToPdfDataUrl(jpegDataUrl, pxWidth, pxHeight) {
    const idx = jpegDataUrl.indexOf(",");
    const b64 = idx >= 0 ? jpegDataUrl.slice(idx + 1) : jpegDataUrl;
    const pdfBytes = jpegBytesToPdfBytes(base64ToBytes(b64), pxWidth, pxHeight);
    return "data:application/pdf;base64," + bytesToBase64(pdfBytes);
  }

  const api = { jpegBytesToPdfBytes, jpegDataUrlToPdfDataUrl };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PdfWriter = api;
})(typeof globalThis !== "undefined" ? globalThis : self);

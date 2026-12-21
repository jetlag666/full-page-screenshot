# Full Page Screenshot

A fast, minimalist, 100% local Chrome and Brave extension for capturing full web pages or custom regions, redacting sensitive details with a built-in blur/mask editor, and exporting to PNG or PDF — with zero tracking, zero accounts, and zero external servers.

> **Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/full-page-screenshot/flaolfdkndndbbelbhjmnopicbmdjojg)** (works on Chrome, Brave, Edge, and other Chromium browsers).

![Full Page Screenshot — Capture & Region Selection](docs/assets/screenshot-1-1280x800.png)

![Full Page Screenshot — Blur & Mask Editor](docs/assets/screenshot-2-1280x800.png)

## Features

- **Full-page capture:** Scrolls and stitches the entire page behind a smooth curtain, with a live preview and progress indicator.
- **Custom region selection:** Drag to select any area of a page with 8-handle resize controls.
- **Built-in Blur & Mask editor:** Paint real Gaussian blur or solid opaque masks over emails, API keys, or private info before saving or copying (`Ctrl+C`) to the clipboard, with up to 20 undo steps.
- **Local PNG & PDF export:** Pure client-side PNG and PDF 1.4 generation — no cloud converters or external CDNs.
- **Keyboard shortcuts:** `Alt+Shift+P` for full-page capture and `Alt+Shift+Z` for region capture (customizable in `chrome://extensions/shortcuts`).
- **Native light & dark mode:** Adapts automatically to your system theme.

## Privacy & Permissions

Everything runs **100% offline inside your browser**. No analytics, no telemetry, no remote code, and no data ever leaves your device.

The extension requests only **4 minimal permissions**:

| Permission | Why it is needed |
| --- | --- |
| `activeTab` | Capture the currently active tab only when you trigger a screenshot. |
| `scripting` | Scroll the page, hide sticky elements during stitching, and draw the region selector. |
| `offscreen` | Stitch tiles and generate PNG/PDF files locally in an offscreen canvas. |
| `downloads` | Save the exported PNG or PDF directly to your computer. |

Read the full [Privacy Policy](https://jetlag666.github.io/full-page-screenshot/privacy-policy.html).

## Install Locally (Chrome / Brave / Edge)

1. Clone or download this repository.
2. Open `chrome://extensions` (or `brave://extensions`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned folder.

## Support

Full Page Screenshot is free and open source. If it saves you time, you can support development on [Ko-fi](https://ko-fi.com/gamah).

## License

[MIT](LICENSE)

# SnapCraft — Website Screenshot Studio

Single-codebase Manifest V3 WebExtension for **Firefox** and **Chromium-based browsers** (Chrome, Edge, Brave, Opera, Vivaldi).

## Features

- **4 Capture Modes**:
  - **Visible Area** (`Alt+Shift+V`)
  - **Select Area** (`Alt+Shift+A`) — smooth Shadow DOM overlay with crosshair guides, live pixel dimensions, `Shift` 1:1 lock, 8 resize handles, and floating Edit / Save / Copy bar
  - **Select Element** — hover-snap to any DOM element on the page
  - **Full Page** (`Alt+Shift+F`) — auto-scrolls, hides sticky/fixed headers and scrollbars, respects HiDPI (`devicePixelRatio`), and stitches seamlessly
- **Delayed Capture**: `None`, `3s`, or `5s` countdown badge on the extension icon for capturing hover menus and dropdowns.
- **Built-in Annotation & Polish Editor**:
  - Arrow, Rectangle, Ellipse, Freehand Pen, Highlighter, Text, **Blur/Redact**, Step Numbering (`1·2·3`), and Crop
  - Undo / Redo (`Ctrl+Z` / `Ctrl+Y`)
  - **Beautify Frame** (padding, corner radius, drop shadow, gradient/solid background)
  - Export as **PNG**, **JPEG**, or **WebP** with quality control, or **Copy to Clipboard**
- **Customizable Options**: Filename templates (`{domain}`, `{title}`, `{mode}`, `{date}`, `{time}`), resolution scaling (`Native HiDPI` vs `1x`), scroll settle delay, theme (`System` / `Dark` / `Light`).

## Build from Single Codebase

```bash
npm run build
```

This generates two ready-to-load extension folders from `src/`:
- `dist/chrome/` — Manifest V3 with `background.service_worker`
- `dist/firefox/` — Manifest V3 with `background.scripts` and `browser_specific_settings.gecko`

## Load Locally

### Chromium (Chrome / Edge / Brave)
1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `dist/chrome/`.

### Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `dist/firefox/manifest.json`.

## Tests

```bash
npm test
```

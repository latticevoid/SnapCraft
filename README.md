# SnapCraft — Website Screenshot Studio

**SnapCraft** is a single-codebase Manifest V3 WebExtension for taking, annotating, and exporting website screenshots across **Firefox (Desktop & Android)** and **Chromium-based browsers** (Chrome, Edge, Brave, Vivaldi, Opera).

It runs 100% locally in your browser with zero external network requests and zero data collection.

---

## Features

### 1. Four Capture Modes
- **Visible Area** (`Alt+Shift+V`) — Captures the current viewport.
- **Select Area** (`Alt+Shift+A`) — Interactive Shadow DOM overlay with:
  - Crosshair alignment guides and live `width × height` pixel badge
  - Drag to draw, hold `Shift` for a 1:1 square lock
  - 8 resize handles and drag-to-reposition
  - Floating **Edit / Save / Copy / Cancel** action bar (`Enter` or double-click to confirm, `Esc` to cancel)
- **Select Element** — Hover over any page block to highlight it and click to capture that exact element.
- **Full Page** (`Alt+Shift+F`) — Auto-scrolls and stitches the entire page while optionally hiding sticky/fixed headers and scrollbars, respecting `devicePixelRatio`, and clamping oversized canvases safely.

### 2. Delayed Capture
- Choose **0s**, **3s**, or **5s** in the popup to trigger a countdown badge on the extension icon—handy for capturing hover menus, tooltips, and dropdowns.

### 3. Built-in Annotation Studio
- **Drawing & Markup Tools** (switchable with `Alt+1`–`Alt+9`):
  - `Alt+1` **Pen** *(default)* — Smooth freehand curves
  - `Alt+2` **Highlight** — Semi-transparent marker
  - `Alt+3` **Arrow** — Directional arrow
  - `Alt+4` **Rect** — Rectangle outline
  - `Alt+5` **Ellipse** — Circle/ellipse outline
  - `Alt+6` **Text** — Inline floating text label (`Enter` to place)
  - `Alt+7` **Blur** — Smooth Gaussian blur with edge-bleed prevention for redacting sensitive info
  - `Alt+8` **Step** — Numbered callout badges (`1`, `2`, `3`…)
  - `Alt+9` **Crop** — Drag to crop and flatten (`Enter` or **Apply Crop**)
- **History**: Lossless vector **Undo** (`Ctrl+Z`) and **Redo** (`Ctrl+Y`).
- **Beautify Frame**: Optional padding, corner radius, drop shadow, and gradient/solid background presets.
- **Export**: Download as **PNG** (lossless), **JPEG**, or **WebP** with adjustable quality, or **Copy** directly to your clipboard.
- **Mobile Studio UI**: On narrow/mobile screens (`<= 760px`), switches to a full-width touch canvas with a bottom tool dock and a slide-up sheet for extra tools, colors, framing, and export.

### 4. Customization & Settings
- **Output**: Default format (`PNG` / `JPEG` / `WebP`), quality slider (`10%–100%`), resolution (`Native HiDPI` or `1x CSS pixels`), after-capture action (`Open Editor` / `Download Immediately` / `Copy to Clipboard`), and **Save As** prompt toggle.
- **Filename Templates**: Supports `{domain}`, `{title}`, `{mode}`, `{date}`, and `{time}` tokens with live preview.
- **Full-Page Tuning**: Configurable scroll settle delay (`50ms–800ms`), toggle to hide sticky/fixed headers after the first frame, and toggle to hide scrollbars.
- **Overlay Toggles**: Crosshair guides, pixel dimensions badge, and element hover-snap.
- **Themes**: **System**, **Dark**, and **Light** modes across the Popup, Studio, and Settings pages.

### 5. Protected Page Handling
- Browser internal and store pages (`chrome://`, `vivaldi://`, `edge://`, `brave://`, `opera://`, `about:`, `view-source:`, `devtools://`, Chrome Web Store, Firefox Add-ons) cannot be captured by extensions; SnapCraft detects these and clearly displays *"This page can't be captured"* in the popup.

---

## Project Structure

```text
├── scripts/
│   ├── build.mjs            # Builds dist/chrome and dist/firefox from src/
│   └── generate-icons.mjs   # Generates 16, 32, 48, 128px PNG icons
├── src/
│   ├── manifest.base.json   # Shared MV3 manifest template
│   ├── assets/icons/        # Generated extension icons
│   ├── background/index.js  # Service worker (Chrome) / background script (Firefox)
│   ├── content/
│   │   ├── selector.js      # Shadow DOM region & element selection overlay
│   │   └── scroller.js      # Full-page scroll & fixed-header handler
│   ├── editor/              # Annotation Studio (HTML, CSS, JS)
│   ├── options/             # Settings page (HTML, CSS, JS)
│   ├── popup/               # Extension popup UI (HTML, CSS, JS)
│   └── shared/
│       ├── ext.js           # Unified browser/chrome API wrapper & URL checks
│       ├── image.js         # OffscreenCanvas crop, stitch, and format conversion
│       └── settings.js      # Storage helpers & filename template formatter
├── tests/
│   └── core.test.mjs        # Unit tests (node --test)
├── package.json
└── README.md
```

---

## Build & Test

Requires **Node.js 18+** (no external npm dependencies).

```bash
# Generate PNG icons (already included in src/assets/icons/)
npm run icons

# Build dist/chrome and dist/firefox from src/
npm run build

# Run unit tests
npm test
```

---

## Installation

### From Prebuilt Releases (Recommended for Users)
Download the latest `.zip` from **GitHub Releases**:
- **Chromium (Chrome / Edge / Brave / Vivaldi / Opera)**:
  1. Download and extract `snapcraft-chrome.zip`.
  2. Open `chrome://extensions` (or your browser's extensions page).
  3. Enable **Developer mode**.
  4. Click **Load unpacked** and select the extracted folder.
- **Firefox (Desktop)**:
  1. Download `snapcraft-firefox.zip` (or install from Firefox Add-ons once published).
  2. Open `about:debugging#/runtime/this-firefox`.
  3. Click **Load Temporary Add-on…** and select `snapcraft-firefox.zip` (or `dist/firefox/manifest.json` if building locally).
- **Firefox for Android**:
  - Install from Firefox Add-ons (AMO) once published, or load via `web-ext` / Firefox Nightly custom add-on collection.

### From Source
1. Clone this repository.
2. Run `npm run build`.
3. Load `dist/chrome/` in Chromium or `dist/firefox/manifest.json` in Firefox.

---

## Permissions & Privacy

- `activeTab` & `scripting`: Used only when you trigger a capture to read the active tab and inject the selection overlay or scroll helper.
- `storage`: Saves your preferences locally and temporarily transfers the captured image to the editor tab (cleaned up immediately on load).
- `downloads` & `clipboardWrite`: Saves or copies screenshots when you request it.
- `contextMenus`: Adds right-click capture shortcuts on desktop browsers (safely skipped on Android).

SnapCraft collects **no telemetry, analytics, or user data**.

---

## License

[MIT](LICENSE)

---

<div align="center">

Built with 💖 by **LatticeVoid**

</div>

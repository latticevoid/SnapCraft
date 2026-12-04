import { ext, getActiveTab, isFirefox, isRestrictedUrl, setBadge } from '../shared/ext.js';
import { convertImageDataUrl, cropDataUrl, stitchSlices } from '../shared/image.js';
import { formatFilename, getSettings } from '../shared/settings.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let lastCaptureAt = 0;
const activeFullPageJobs = new Map(); // tabId -> { cancelled: boolean }

function setupContextMenus() {
  if (!ext.contextMenus) return;
  try {
    ext.contextMenus.removeAll(() => {
      // Ignore lastError in Chrome if any
      void ext.runtime?.lastError;
      const items = [
        { id: 'snapcraft-visible', title: 'Capture Visible Area', contexts: ['page', 'selection', 'image'] },
        { id: 'snapcraft-area', title: 'Select Area or Element', contexts: ['page', 'selection', 'image'] },
        { id: 'snapcraft-full', title: 'Capture Full Page', contexts: ['page', 'selection', 'image'] }
      ];
      for (const item of items) {
        ext.contextMenus.create(item, () => void ext.runtime?.lastError);
      }
    });
  } catch {
    // Ignore context menu setup errors
  }
}

ext.runtime.onInstalled.addListener(setupContextMenus);
ext.runtime.onStartup?.addListener(setupContextMenus);

ext.contextMenus?.onClicked?.addListener(async (info, tab) => {
  const targetTab = tab?.id ? tab : await getActiveTab();
  if (!targetTab) return;
  if (info.menuItemId === 'snapcraft-visible') {
    await handleCaptureVisible(targetTab);
  } else if (info.menuItemId === 'snapcraft-area') {
    await handleStartAreaSelect(targetTab);
  } else if (info.menuItemId === 'snapcraft-full') {
    await handleCaptureFullPage(targetTab);
  }
});

ext.commands?.onCommand.addListener(async (command) => {
  const tab = await getActiveTab();
  if (!tab) return;
  if (command === 'capture-visible') {
    await handleCaptureVisible(tab);
  } else if (command === 'capture-area') {
    await handleStartAreaSelect(tab);
  } else if (command === 'capture-full') {
    await handleCaptureFullPage(tab);
  }
});

async function captureVisibleTabSafe(windowId) {
  const minInterval = isFirefox() ? 60 : 530;
  for (let attempt = 0; attempt < 4; attempt++) {
    const elapsed = Date.now() - lastCaptureAt;
    if (elapsed < minInterval) {
      await sleep(minInterval - elapsed);
    }
    try {
      const dataUrl = await ext.tabs.captureVisibleTab(windowId, { format: 'png' });
      lastCaptureAt = Date.now();
      return dataUrl;
    } catch (err) {
      const msg = String(err?.message ?? err);
      if (msg.includes('MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND') && attempt < 3) {
        await sleep(550);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed to capture tab after retries');
}

async function runCountdown(tabId, delaySeconds) {
  if (!delaySeconds || delaySeconds <= 0) return;
  for (let s = delaySeconds; s > 0; s--) {
    await setBadge(String(s), '#4f46e5', tabId);
    await sleep(1000);
  }
  await setBadge('', '#4f46e5', tabId);
}

async function cleanupOldCaptures() {
  try {
    const all = await ext.storage.local.get(null);
    const now = Date.now();
    const staleKeys = [];
    for (const [key, val] of Object.entries(all)) {
      if (key.startsWith('capture_') && (!val?.createdAt || now - val.createdAt > 10 * 60 * 1000)) {
        staleKeys.push(key);
      }
    }
    if (staleKeys.length > 0) {
      await ext.storage.local.remove(staleKeys);
    }
  } catch {
    // Non-fatal
  }
}

async function finalizeCapture({ dataUrl, tab, mode, settings, actionOverride, width, height }) {
  const action = actionOverride || settings.afterCapture || 'editor';
  const meta = {
    url: tab?.url ?? '',
    title: tab?.title ?? 'Screenshot',
    mode,
    format: settings.format
  };

  if (action === 'download') {
    const filename = formatFilename(settings.filenameTemplate, meta);
    await ext.downloads.download({
      url: dataUrl,
      filename,
      saveAs: Boolean(settings.saveAs)
    });
    await setBadge('OK', '#10b981', tab?.id);
    setTimeout(() => setBadge('', '#10b981', tab?.id), 1500);
    return { ok: true, action: 'download', filename };
  }

  await cleanupOldCaptures();
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await ext.storage.local.set({
    [`capture_${id}`]: {
      id,
      dataUrl,
      url: meta.url,
      title: meta.title,
      mode,
      format: settings.format,
      quality: settings.quality,
      width: width ?? null,
      height: height ?? null,
      autoCopy: action === 'clipboard',
      createdAt: Date.now()
    }
  });

  const editorUrl = ext.runtime.getURL(`editor/editor.html?id=${id}`);
  await ext.tabs.create({ url: editorUrl });
  return { ok: true, action, id };
}

async function handleCaptureVisible(tab, { delaySeconds = 0, actionOverride } = {}) {
  if (isRestrictedUrl(tab.url)) {
    throw new Error("This page can't be captured. Open a regular website first.");
  }
  const settings = await getSettings();
  await runCountdown(tab.id, delaySeconds);

  const rawDataUrl = await captureVisibleTabSafe(tab.windowId);
  const scale = settings.captureScale === '1x' ? await getTabScaleFactor(tab.id) : 1;
  const processed = await convertImageDataUrl(rawDataUrl, {
    format: settings.format,
    quality: settings.quality,
    scale
  });

  return finalizeCapture({
    dataUrl: processed,
    tab,
    mode: 'visible',
    settings,
    actionOverride
  });
}

async function getTabScaleFactor(tabId) {
  try {
    const results = await ext.scripting.executeScript({
      target: { tabId },
      func: () => window.devicePixelRatio || 1
    });
    const dpr = results?.[0]?.result ?? 1;
    return dpr > 1 ? 1 / dpr : 1;
  } catch {
    return 1;
  }
}

async function handleStartAreaSelect(tab, { mode = 'region' } = {}) {
  if (isRestrictedUrl(tab.url)) {
    throw new Error('Cannot inject selection overlay on restricted browser pages. Use "Visible Area" instead.');
  }
  const settings = await getSettings();

  await ext.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['content/selector.js']
  });

  await ext.tabs.sendMessage(tab.id, {
    type: 'SNAPCRAFT_INIT_SELECTOR',
    options: {
      mode,
      showCrosshairs: settings.showCrosshairs,
      showDimensions: settings.showDimensions,
      enableElementSnap: settings.enableElementSnap
    }
  });

  return { ok: true };
}

async function handleAreaSelected(tab, payload) {
  const settings = await getSettings();
  // Wait a frame for the overlay to hide completely before capturing
  await sleep(60);
  const rawDataUrl = await captureVisibleTabSafe(tab.windowId);
  const cropped = await cropDataUrl(rawDataUrl, payload.rect, {
    format: settings.format,
    quality: settings.quality,
    captureScale: settings.captureScale
  });

  return finalizeCapture({
    dataUrl: cropped.dataUrl,
    tab,
    mode: payload.mode === 'element' ? 'element' : 'area',
    settings,
    actionOverride: payload.actionOverride,
    width: cropped.width,
    height: cropped.height
  });
}

async function handleCaptureFullPage(tab, { delaySeconds = 0, actionOverride } = {}) {
  if (isRestrictedUrl(tab.url)) {
    throw new Error('Full-page capture is not available on restricted browser pages.');
  }
  if (activeFullPageJobs.has(tab.id)) {
    throw new Error('A full-page capture is already in progress on this tab.');
  }

  const settings = await getSettings();
  await runCountdown(tab.id, delaySeconds);

  const job = { cancelled: false };
  activeFullPageJobs.set(tab.id, job);

  try {
    await ext.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content/scroller.js']
    });

    const initResp = await ext.tabs.sendMessage(tab.id, {
      type: 'SNAPCRAFT_SCROLL_PREPARE',
      options: {
        hideScrollbars: settings.hideScrollbars
      }
    });

    if (!initResp?.ok) {
      throw new Error(initResp?.error || 'Could not prepare page for scrolling capture.');
    }

    const { totalWidth, totalHeight, viewportWidth, viewportHeight, dpr } = initResp;
    const stepY = Math.max(100, viewportHeight - 40); // slight overlap avoids hairline seams
    const stepX = Math.max(100, viewportWidth);

    const yPositions = [];
    for (let y = 0; y < totalHeight; y += stepY) {
      const clampedY = Math.min(y, Math.max(0, totalHeight - viewportHeight));
      if (yPositions.length === 0 || yPositions[yPositions.length - 1] !== clampedY) {
        yPositions.push(clampedY);
      }
      if (clampedY + viewportHeight >= totalHeight) break;
    }
    if (yPositions.length === 0) yPositions.push(0);

    const xPositions = [];
    for (let x = 0; x < totalWidth; x += stepX) {
      const clampedX = Math.min(x, Math.max(0, totalWidth - viewportWidth));
      if (xPositions.length === 0 || xPositions[xPositions.length - 1] !== clampedX) {
        xPositions.push(clampedX);
      }
      if (clampedX + viewportWidth >= totalWidth) break;
    }
    if (xPositions.length === 0) xPositions.push(0);

    const slices = [];
    const totalSteps = xPositions.length * yPositions.length;
    let currentStep = 0;
    let fixedHidden = false;

    for (const targetY of yPositions) {
      for (const targetX of xPositions) {
        if (job.cancelled) {
          throw new Error('Full-page capture cancelled.');
        }

        currentStep++;
        const pct = Math.round((currentStep / totalSteps) * 100);
        await setBadge(`${pct}%`, '#0ea5e9', tab.id);

        if (currentStep > 1 && settings.hideFixedHeaders && !fixedHidden) {
          await ext.tabs.sendMessage(tab.id, { type: 'SNAPCRAFT_HIDE_FIXED' });
          fixedHidden = true;
        }

        const scrollResp = await ext.tabs.sendMessage(tab.id, {
          type: 'SNAPCRAFT_SCROLL_TO',
          x: targetX,
          y: targetY,
          delay: settings.fullPageDelay
        });

        if (scrollResp?.cancelled) {
          job.cancelled = true;
          throw new Error('Full-page capture cancelled.');
        }

        const dataUrl = await captureVisibleTabSafe(tab.windowId);
        slices.push({
          dataUrl,
          scrollX: scrollResp.actualX,
          scrollY: scrollResp.actualY,
          viewportWidth,
          viewportHeight
        });
      }
    }

    await setBadge('...', '#4f46e5', tab.id);

    const stitched = await stitchSlices(slices, totalWidth, totalHeight, dpr, {
      format: settings.format,
      quality: settings.quality,
      captureScale: settings.captureScale
    });

    await setBadge('', '#4f46e5', tab.id);

    return await finalizeCapture({
      dataUrl: stitched.dataUrl,
      tab,
      mode: 'full',
      settings,
      actionOverride,
      width: stitched.width,
      height: stitched.height
    });
  } finally {
    activeFullPageJobs.delete(tab.id);
    await setBadge('', '#4f46e5', tab.id);
    try {
      await ext.tabs.sendMessage(tab.id, { type: 'SNAPCRAFT_SCROLL_RESTORE' });
    } catch {
      // Tab may have navigated or closed
    }
  }
}

ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      const tab = message.tabId
        ? await ext.tabs.get(message.tabId)
        : (sender?.tab ?? await getActiveTab());

      switch (message.type) {
        case 'CAPTURE_VISIBLE': {
          if (!tab) throw new Error('No active tab found.');
          const res = await handleCaptureVisible(tab, message);
          sendResponse(res);
          break;
        }
        case 'START_AREA_SELECT': {
          if (!tab) throw new Error('No active tab found.');
          const res = await handleStartAreaSelect(tab, message);
          sendResponse(res);
          break;
        }
        case 'AREA_SELECTED': {
          if (!tab) throw new Error('No active tab found.');
          const res = await handleAreaSelected(tab, message);
          sendResponse(res);
          break;
        }
        case 'CAPTURE_FULL_PAGE': {
          if (!tab) throw new Error('No active tab found.');
          const res = await handleCaptureFullPage(tab, message);
          sendResponse(res);
          break;
        }
        case 'CANCEL_FULL_PAGE': {
          if (tab?.id && activeFullPageJobs.has(tab.id)) {
            activeFullPageJobs.get(tab.id).cancelled = true;
          }
          sendResponse({ ok: true });
          break;
        }
        case 'DOWNLOAD_IMAGE': {
          const downloadId = await ext.downloads.download({
            url: message.dataUrl,
            filename: message.filename,
            saveAs: Boolean(message.saveAs)
          });
          sendResponse({ ok: true, downloadId });
          break;
        }
        default:
          sendResponse({ ok: false, error: 'Unknown message type' });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message ?? String(err) });
    }
  })();
  return true; // keep message channel open for async response
});

import { applyTheme, ext } from '../shared/ext.js';
import { formatFilename, getMimeForFormat, getSettings, saveSettings } from '../shared/settings.js';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const textInput = document.getElementById('text-input');
const toastEl = document.getElementById('toast');
const cropBar = document.getElementById('crop-bar');

const docTitleEl = document.getElementById('doc-title');
const docDimsEl = document.getElementById('doc-dims');
const undoBtn = document.getElementById('undo-btn');
const redoBtn = document.getElementById('redo-btn');
const copyBtn = document.getElementById('copy-btn');
const downloadBtn = document.getElementById('download-btn');
const clearBtn = document.getElementById('clear-btn');

const strokeRange = document.getElementById('stroke-range');
const strokeVal = document.getElementById('stroke-val');
const customColor = document.getElementById('custom-color');
const frameEnabledEl = document.getElementById('frame-enabled');
const frameControlsEl = document.getElementById('frame-controls');
const framePaddingEl = document.getElementById('frame-padding');
const frameRadiusEl = document.getElementById('frame-radius');
const frameBgEl = document.getElementById('frame-bg');
const padVal = document.getElementById('pad-val');
const radVal = document.getElementById('rad-val');

const exportFormatEl = document.getElementById('export-format');
const exportQualityEl = document.getElementById('export-quality');
const qualityVal = document.getElementById('quality-val');
const qualityField = document.getElementById('quality-field');

let settings = null;
let captureMeta = { title: 'Screenshot', url: '', mode: 'capture' };
let baseImage = new Image();
let annotations = [];
let redoStack = [];
let activeTool = 'pen';
let activeColor = '#ef4444';
let activeStroke = 4;
let stepCounter = 1;
let draft = null;
let cropRect = null;
let pendingTextPos = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

function getFrameOffset() {
  return frameEnabledEl.checked ? Number(framePaddingEl.value) : 0;
}

function toImageCoords(e) {
  const r = canvas.getBoundingClientRect();
  const cx = (e.clientX - r.left) * (canvas.width / r.width);
  const cy = (e.clientY - r.top) * (canvas.height / r.height);
  const off = getFrameOffset();
  return { x: cx - off, y: cy - off };
}

function updateButtons() {
  undoBtn.disabled = annotations.length === 0;
  redoBtn.disabled = redoStack.length === 0;
  qualityField.style.display = exportFormatEl.value === 'png' ? 'none' : 'flex';
}

function drawRoundedRectPath(c, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + radius, y);
  c.arcTo(x + w, y, x + w, y + h, radius);
  c.arcTo(x + w, y + h, x, y + h, radius);
  c.arcTo(x, y + h, x, y, radius);
  c.arcTo(x, y, x + w, y, radius);
  c.closePath();
}

function fillBackground(c, w, h, bgValue) {
  if (bgValue.startsWith('linear-gradient')) {
    const colors = bgValue.match(/#[0-9a-fA-F]{6}/g) || ['#4f46e5', '#0ea5e9'];
    const grad = c.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(1, colors[colors.length - 1]);
    c.fillStyle = grad;
  } else {
    c.fillStyle = bgValue;
  }
  c.fillRect(0, 0, w, h);
}

function drawAnnotation(c, item) {
  c.save();
  c.strokeStyle = item.color;
  c.fillStyle = item.color;
  c.lineWidth = item.stroke;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  if (item.type === 'rect') {
    c.strokeRect(item.x, item.y, item.w, item.h);
  } else if (item.type === 'ellipse') {
    c.beginPath();
    c.ellipse(
      item.x + item.w / 2,
      item.y + item.h / 2,
      Math.abs(item.w / 2),
      Math.abs(item.h / 2),
      0,
      0,
      Math.PI * 2
    );
    c.stroke();
  } else if (item.type === 'arrow') {
    const headLen = Math.max(12, item.stroke * 3.4);
    const angle = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
    c.beginPath();
    c.moveTo(item.x1, item.y1);
    c.lineTo(item.x2, item.y2);
    c.stroke();

    c.beginPath();
    c.moveTo(item.x2, item.y2);
    c.lineTo(item.x2 - headLen * Math.cos(angle - Math.PI / 6), item.y2 - headLen * Math.sin(angle - Math.PI / 6));
    c.lineTo(item.x2 - headLen * Math.cos(angle + Math.PI / 6), item.y2 - headLen * Math.sin(angle + Math.PI / 6));
    c.closePath();
    c.fill();
  } else if (item.type === 'pen' || item.type === 'highlighter') {
    if (item.type === 'highlighter') {
      c.globalAlpha = 0.36;
      c.lineWidth = item.stroke * 4;
    }
    if (item.points.length > 1) {
      c.beginPath();
      c.moveTo(item.points[0].x, item.points[0].y);
      if (item.points.length === 2) {
        c.lineTo(item.points[1].x, item.points[1].y);
      } else {
        for (let i = 1; i < item.points.length - 1; i++) {
          const midX = (item.points[i].x + item.points[i + 1].x) / 2;
          const midY = (item.points[i].y + item.points[i + 1].y) / 2;
          c.quadraticCurveTo(item.points[i].x, item.points[i].y, midX, midY);
        }
        const last = item.points[item.points.length - 1];
        c.lineTo(last.x, last.y);
      }
      c.stroke();
    }
  } else if (item.type === 'text') {
    const fontSize = Math.max(16, item.stroke * 4 + 6);
    c.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    c.textBaseline = 'top';
    c.shadowColor = 'rgba(0,0,0,0.45)';
    c.shadowBlur = 4;
    c.fillText(item.text, item.x, item.y);
  } else if (item.type === 'step') {
    const r = Math.max(13, item.stroke * 2.5 + 6);
    c.beginPath();
    c.arc(item.x, item.y, r, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#ffffff';
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = `700 ${Math.round(r * 1.1)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(item.num), item.x, item.y + 1);
  } else if (item.type === 'blur') {
    const bx = Math.max(0, Math.round(Math.min(item.x, item.x + item.w)));
    const by = Math.max(0, Math.round(Math.min(item.y, item.y + item.h)));
    const bw = Math.min(baseImage.width - bx, Math.round(Math.abs(item.w)));
    const bh = Math.min(baseImage.height - by, Math.round(Math.abs(item.h)));
    if (bw > 2 && bh > 2) {
      const blurRadius = Math.max(8, item.stroke * 3);
      const pad = blurRadius * 2;
      const sx = Math.max(0, bx - pad);
      const sy = Math.max(0, by - pad);
      const sw = Math.min(baseImage.width - sx, bw + (bx - sx) + pad);
      const sh = Math.min(baseImage.height - sy, bh + (by - sy) + pad);

      const tmp = document.createElement('canvas');
      tmp.width = sw;
      tmp.height = sh;
      const tctx = tmp.getContext('2d');
      tctx.filter = `blur(${blurRadius}px)`;
      tctx.drawImage(baseImage, sx, sy, sw, sh, 0, 0, sw, sh);

      const innerX = bx - sx;
      const innerY = by - sy;
      c.drawImage(tmp, innerX, innerY, bw, bh, bx, by, bw, bh);
    }
  }
  c.restore();
}

function render(includeOverlay = true) {
  if (!baseImage.width) return;
  const pad = getFrameOffset();
  const radius = frameEnabledEl.checked ? Number(frameRadiusEl.value) : 0;
  const totalW = baseImage.width + pad * 2;
  const totalH = baseImage.height + pad * 2;

  if (canvas.width !== totalW || canvas.height !== totalH) {
    canvas.width = totalW;
    canvas.height = totalH;
  }

  ctx.clearRect(0, 0, totalW, totalH);

  if (frameEnabledEl.checked) {
    fillBackground(ctx, totalW, totalH, frameBgEl.value);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    drawRoundedRectPath(ctx, pad, pad, baseImage.width, baseImage.height, radius);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, pad, pad, baseImage.width, baseImage.height, radius);
    ctx.clip();
  }

  ctx.save();
  ctx.translate(pad, pad);
  ctx.drawImage(baseImage, 0, 0);

  for (const item of annotations) {
    drawAnnotation(ctx, item);
  }
  if (draft && draft.type !== 'crop') {
    drawAnnotation(ctx, draft);
  }
  ctx.restore();

  if (frameEnabledEl.checked) {
    ctx.restore();
  }

  if (includeOverlay && cropRect && Math.abs(cropRect.w) > 4 && Math.abs(cropRect.h) > 4) {
    const rx = pad + Math.min(cropRect.x, cropRect.x + cropRect.w);
    const ry = pad + Math.min(cropRect.y, cropRect.y + cropRect.h);
    const rw = Math.abs(cropRect.w);
    const rh = Math.abs(cropRect.h);
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(0, 0, totalW, ry);
    ctx.fillRect(0, ry + rh, totalW, totalH - (ry + rh));
    ctx.fillRect(0, ry, rx, rh);
    ctx.fillRect(rx + rw, ry, totalW - (rx + rw), rh);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  }

  docDimsEl.textContent = `${totalW} × ${totalH} px`;
}

function setTool(tool) {
  activeTool = tool;
  for (const btn of document.querySelectorAll('.tool-btn, .m-dock-btn[data-tool], .sheet-tool-btn')) {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  }
  cropBar.classList.toggle('hidden', tool !== 'crop');
  if (tool !== 'crop') {
    cropRect = null;
    render();
  }
}

function applyCrop() {
  if (!cropRect) return;
  const x = Math.max(0, Math.round(Math.min(cropRect.x, cropRect.x + cropRect.w)));
  const y = Math.max(0, Math.round(Math.min(cropRect.y, cropRect.y + cropRect.h)));
  const w = Math.min(baseImage.width - x, Math.round(Math.abs(cropRect.w)));
  const h = Math.min(baseImage.height - y, Math.round(Math.abs(cropRect.h)));
  if (w < 8 || h < 8) return;

  // Flatten current annotations into cropped image
  const flat = document.createElement('canvas');
  flat.width = w;
  flat.height = h;
  const fctx = flat.getContext('2d');
  fctx.translate(-x, -y);
  fctx.drawImage(baseImage, 0, 0);
  for (const item of annotations) {
    drawAnnotation(fctx, item);
  }

  const nextImg = new Image();
  nextImg.onload = () => {
    baseImage = nextImg;
    annotations = [];
    redoStack = [];
    cropRect = null;
    setTool('pen');
    updateButtons();
    render();
    showToast(`Cropped to ${w} × ${h}`);
  };
  nextImg.src = flat.toDataURL('image/png');
}

function commitText() {
  const val = textInput.value.trim();
  if (val && pendingTextPos) {
    annotations.push({
      type: 'text',
      x: pendingTextPos.x,
      y: pendingTextPos.y,
      text: val,
      color: activeColor,
      stroke: activeStroke
    });
    redoStack = [];
    updateButtons();
    render();
  }
  textInput.value = '';
  textInput.classList.add('hidden');
  pendingTextPos = null;
}

function exportBlob(format, quality) {
  render(false);
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob),
      getMimeForFormat(format),
      Math.min(1, Math.max(0.1, quality / 100))
    );
  });
}

async function copyToClipboard() {
  try {
    const blob = await exportBlob('png', 100);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    showToast('Copied image to clipboard');
  } catch (err) {
    showToast(`Copy failed: ${err.message || err}`);
  }
}

async function downloadImage() {
  const format = exportFormatEl.value;
  const quality = Number(exportQualityEl.value);
  const blob = await exportBlob(format, quality);
  const reader = new FileReader();
  reader.onloadend = async () => {
    const filename = formatFilename(settings.filenameTemplate, {
      ...captureMeta,
      format
    });
    await ext.runtime.sendMessage({
      type: 'DOWNLOAD_IMAGE',
      dataUrl: reader.result,
      filename,
      saveAs: settings.saveAs
    });
    showToast(`Saved ${filename}`);
  };
  reader.readAsDataURL(blob);
}

function bindEvents() {
  const sidebarEl = document.getElementById('sidebar');
  const sheetBackdrop = document.getElementById('sheet-backdrop');
  const mobileMoreBtn = document.getElementById('mobile-more-btn');

  function closeMobileSheet() {
    sidebarEl.classList.remove('open');
    sheetBackdrop.classList.add('hidden');
    mobileMoreBtn.classList.remove('active');
  }

  mobileMoreBtn.addEventListener('click', () => {
    const isOpen = sidebarEl.classList.toggle('open');
    sheetBackdrop.classList.toggle('hidden', !isOpen);
    mobileMoreBtn.classList.toggle('active', isOpen);
  });

  sheetBackdrop.addEventListener('click', closeMobileSheet);

  for (const btn of document.querySelectorAll('.tool-btn, .m-dock-btn[data-tool], .sheet-tool-btn')) {
    btn.addEventListener('click', () => {
      setTool(btn.dataset.tool);
      closeMobileSheet();
    });
  }

  for (const sw of document.querySelectorAll('.swatch')) {
    sw.addEventListener('click', () => {
      activeColor = sw.dataset.color;
      customColor.value = activeColor;
      for (const s of document.querySelectorAll('.swatch')) s.classList.remove('active');
      sw.classList.add('active');
    });
  }

  customColor.addEventListener('input', () => {
    activeColor = customColor.value;
    for (const s of document.querySelectorAll('.swatch')) s.classList.remove('active');
  });

  strokeRange.addEventListener('input', () => {
    activeStroke = Number(strokeRange.value);
    strokeVal.textContent = `${activeStroke}px`;
  });

  frameEnabledEl.addEventListener('change', () => {
    frameControlsEl.classList.toggle('disabled', !frameEnabledEl.checked);
    render();
  });
  framePaddingEl.addEventListener('input', () => {
    padVal.textContent = `${framePaddingEl.value}px`;
    render();
  });
  frameRadiusEl.addEventListener('input', () => {
    radVal.textContent = `${frameRadiusEl.value}px`;
    render();
  });
  frameBgEl.addEventListener('change', () => render());

  exportFormatEl.addEventListener('change', updateButtons);
  exportQualityEl.addEventListener('input', () => {
    qualityVal.textContent = `${exportQualityEl.value}%`;
  });

  undoBtn.addEventListener('click', () => {
    if (annotations.length === 0) return;
    redoStack.push(annotations.pop());
    updateButtons();
    render();
  });

  redoBtn.addEventListener('click', () => {
    if (redoStack.length === 0) return;
    annotations.push(redoStack.pop());
    updateButtons();
    render();
  });

  clearBtn.addEventListener('click', () => {
    if (annotations.length === 0) return;
    annotations = [];
    redoStack = [];
    stepCounter = 1;
    updateButtons();
    render();
  });

  document.getElementById('apply-crop-btn').addEventListener('click', applyCrop);
  document.getElementById('cancel-crop-btn').addEventListener('click', () => {
    cropRect = null;
    setTool('pen');
  });

  document.getElementById('theme-toggle').addEventListener('click', async () => {
    const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    await saveSettings({ theme: next });
  });

  copyBtn.addEventListener('click', copyToClipboard);
  downloadBtn.addEventListener('click', downloadImage);

  textInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitText();
    } else if (e.key === 'Escape') {
      textInput.value = '';
      textInput.classList.add('hidden');
      pendingTextPos = null;
    }
  });
  textInput.addEventListener('blur', commitText);

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const pos = toImageCoords(e);

    if (activeTool === 'text') {
      e.preventDefault();
      if (!textInput.classList.contains('hidden')) {
        commitText();
      }
      pendingTextPos = pos;
      const r = canvas.getBoundingClientRect();
      textInput.style.left = `${Math.max(0, Math.min(r.width - 150, e.clientX - r.left))}px`;
      textInput.style.top = `${Math.max(0, Math.min(r.height - 36, e.clientY - r.top))}px`;
      textInput.classList.remove('hidden');
      requestAnimationFrame(() => textInput.focus());
      return;
    }

    if (activeTool === 'step') {
      annotations.push({
        type: 'step',
        x: pos.x,
        y: pos.y,
        num: stepCounter++,
        color: activeColor,
        stroke: activeStroke
      });
      redoStack = [];
      updateButtons();
      render();
      return;
    }

    if (activeTool === 'crop') {
      cropRect = { x: pos.x, y: pos.y, w: 0, h: 0 };
      draft = { type: 'crop', startX: pos.x, startY: pos.y };
      return;
    }

    if (activeTool === 'pen' || activeTool === 'highlighter') {
      draft = { type: activeTool, color: activeColor, stroke: activeStroke, points: [pos] };
    } else if (activeTool === 'arrow') {
      draft = { type: 'arrow', color: activeColor, stroke: activeStroke, x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y };
    } else if (activeTool === 'rect' || activeTool === 'ellipse' || activeTool === 'blur') {
      draft = { type: activeTool, color: activeColor, stroke: activeStroke, x: pos.x, y: pos.y, w: 0, h: 0 };
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!draft) return;
    const pos = toImageCoords(e);
    if (draft.type === 'crop') {
      cropRect = { x: draft.startX, y: draft.startY, w: pos.x - draft.startX, h: pos.y - draft.startY };
    } else if (draft.type === 'pen' || draft.type === 'highlighter') {
      draft.points.push(pos);
    } else if (draft.type === 'arrow') {
      draft.x2 = pos.x;
      draft.y2 = pos.y;
    } else {
      draft.w = pos.x - draft.x;
      draft.h = pos.y - draft.y;
    }
    render();
  });

  const finishPointer = () => {
    if (!draft) return;
    if (draft.type !== 'crop') {
      const valid =
        draft.type === 'pen' || draft.type === 'highlighter'
          ? draft.points.length > 1
          : draft.type === 'arrow'
            ? Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) > 4
            : Math.abs(draft.w) > 4 && Math.abs(draft.h) > 4;
      if (valid) {
        annotations.push(draft);
        redoStack = [];
        updateButtons();
      }
    }
    draft = null;
    render();
  };

  window.addEventListener('pointerup', finishPointer);
  window.addEventListener('pointercancel', finishPointer);

  window.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const toolMap = {
        1: 'pen',
        2: 'highlighter',
        3: 'arrow',
        4: 'rect',
        5: 'ellipse',
        6: 'text',
        7: 'blur',
        8: 'step',
        9: 'crop'
      };
      if (toolMap[e.key]) {
        e.preventDefault();
        if (document.activeElement === textInput) {
          commitText();
        }
        setTool(toolMap[e.key]);
        return;
      }
    }

    if (document.activeElement === textInput) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'z') {
      e.preventDefault();
      undoBtn.click();
    } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
      e.preventDefault();
      redoBtn.click();
    } else if (e.key === 'Enter' && activeTool === 'crop' && cropRect) {
      e.preventDefault();
      applyCrop();
    }
  });
}

async function init() {
  settings = await getSettings();
  applyTheme(settings.theme);

  exportFormatEl.value = settings.format;
  exportQualityEl.value = settings.quality;
  qualityVal.textContent = `${settings.quality}%`;
  updateButtons();
  bindEvents();

  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  if (!id) {
    docTitleEl.textContent = 'No capture loaded';
    return;
  }

  const key = `capture_${id}`;
  const stored = await ext.storage.local.get(key);
  const payload = stored?.[key];
  if (!payload?.dataUrl) {
    docTitleEl.textContent = 'Capture expired or missing';
    return;
  }

  captureMeta = {
    title: payload.title || 'Screenshot',
    url: payload.url || '',
    mode: payload.mode || 'capture'
  };
  docTitleEl.textContent = captureMeta.title;

  baseImage.onload = async () => {
    render();
    // Clean up temporary storage once loaded into memory
    ext.storage.local.remove(key).catch(() => {});
    if (payload.autoCopy) {
      await copyToClipboard();
    }
  };
  baseImage.src = payload.dataUrl;
}

init();

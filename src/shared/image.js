import { getMimeForFormat } from './settings.js';

const MAX_CANVAS_SIDE = 16384;
const MAX_CANVAS_AREA = 268435456; // 16384 * 16384

export async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsDataURL(blob);
  });
}

export async function convertImageDataUrl(dataUrl, { format = 'png', quality = 92, scale = 1 } = {}) {
  if (format === 'png' && scale === 1) {
    return dataUrl;
  }
  const blob = await dataUrlToBlob(dataUrl);
  const bitmap = await createImageBitmap(blob);
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  if (format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const outBlob = await canvas.convertToBlob({
    type: getMimeForFormat(format),
    quality: Math.min(1, Math.max(0.1, quality / 100))
  });
  return blobToDataUrl(outBlob);
}

export function computeCropPixels(rect, imgWidth, imgHeight) {
  const dpr = rect.dpr || 1;
  const sx = Math.max(0, Math.min(imgWidth - 1, Math.round(rect.x * dpr)));
  const sy = Math.max(0, Math.min(imgHeight - 1, Math.round(rect.y * dpr)));
  const sw = Math.max(1, Math.min(imgWidth - sx, Math.round(rect.width * dpr)));
  const sh = Math.max(1, Math.min(imgHeight - sy, Math.round(rect.height * dpr)));
  return { sx, sy, sw, sh };
}

export async function cropDataUrl(dataUrl, rect, { format = 'png', quality = 92, captureScale = 'native' } = {}) {
  const blob = await dataUrlToBlob(dataUrl);
  const bitmap = await createImageBitmap(blob);
  const { sx, sy, sw, sh } = computeCropPixels(rect, bitmap.width, bitmap.height);

  const dpr = rect.dpr || 1;
  const outScale = captureScale === '1x' && dpr > 1 ? 1 / dpr : 1;
  const outW = Math.max(1, Math.round(sw * outScale));
  const outH = Math.max(1, Math.round(sh * outScale));

  const canvas = new OffscreenCanvas(outW, outH);
  const ctx = canvas.getContext('2d');
  if (format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
  }
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, outW, outH);
  bitmap.close();

  const outBlob = await canvas.convertToBlob({
    type: getMimeForFormat(format),
    quality: Math.min(1, Math.max(0.1, quality / 100))
  });

  return {
    dataUrl: await blobToDataUrl(outBlob),
    width: outW,
    height: outH
  };
}

export function computeStitchDimensions(totalWidth, totalHeight, dpr = 1, captureScale = 'native') {
  const baseScale = captureScale === '1x' ? 1 : dpr;
  let targetW = Math.max(1, Math.round(totalWidth * baseScale));
  let targetH = Math.max(1, Math.round(totalHeight * baseScale));

  let clampFactor = 1;
  if (targetW > MAX_CANVAS_SIDE) {
    clampFactor = Math.min(clampFactor, MAX_CANVAS_SIDE / targetW);
  }
  if (targetH > MAX_CANVAS_SIDE) {
    clampFactor = Math.min(clampFactor, MAX_CANVAS_SIDE / targetH);
  }
  if (targetW * targetH * clampFactor * clampFactor > MAX_CANVAS_AREA) {
    clampFactor = Math.min(clampFactor, Math.sqrt(MAX_CANVAS_AREA / (targetW * targetH)));
  }

  return {
    width: Math.max(1, Math.round(targetW * clampFactor)),
    height: Math.max(1, Math.round(targetH * clampFactor)),
    drawScale: (baseScale / dpr) * clampFactor,
    scaled: clampFactor < 1
  };
}

export async function stitchSlices(slices, totalWidth, totalHeight, dpr = 1, { format = 'png', quality = 92, captureScale = 'native' } = {}) {
  const dims = computeStitchDimensions(totalWidth, totalHeight, dpr, captureScale);
  const canvas = new OffscreenCanvas(dims.width, dims.height);
  const ctx = canvas.getContext('2d');

  if (format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dims.width, dims.height);
  }

  for (const slice of slices) {
    const blob = await dataUrlToBlob(slice.dataUrl);
    const bitmap = await createImageBitmap(blob);
    const dx = Math.round(slice.scrollX * dpr * dims.drawScale);
    const dy = Math.round(slice.scrollY * dpr * dims.drawScale);
    const dw = Math.round(bitmap.width * dims.drawScale);
    const dh = Math.round(bitmap.height * dims.drawScale);
    ctx.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, dx, dy, dw, dh);
    bitmap.close();
  }

  const outBlob = await canvas.convertToBlob({
    type: getMimeForFormat(format),
    quality: Math.min(1, Math.max(0.1, quality / 100))
  });

  return {
    dataUrl: await blobToDataUrl(outBlob),
    width: dims.width,
    height: dims.height,
    scaled: dims.scaled
  };
}

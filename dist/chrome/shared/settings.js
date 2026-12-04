import { ext } from './ext.js';

export const SETTINGS_KEY = 'snapcraft_settings';

export const DEFAULT_SETTINGS = {
  format: 'png',           // 'png' | 'jpeg' | 'webp'
  quality: 92,             // 10 - 100
  afterCapture: 'editor',  // 'editor' | 'download' | 'clipboard'
  filenameTemplate: 'screenshot-{domain}-{date}-{time}',
  captureScale: 'native',  // 'native' | '1x'
  fullPageDelay: 180,      // ms
  hideFixedHeaders: true,
  hideScrollbars: true,
  showCrosshairs: true,
  showDimensions: true,
  enableElementSnap: true,
  theme: 'system',         // 'system' | 'dark' | 'light'
  saveAs: false
};

export async function getSettings() {
  try {
    const result = await ext.storage.local.get(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(result?.[SETTINGS_KEY] ?? {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await ext.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export async function resetSettings() {
  await ext.storage.local.set({ [SETTINGS_KEY]: { ...DEFAULT_SETTINGS } });
  return { ...DEFAULT_SETTINGS };
}

export function sanitizeFilenamePart(value, fallback = 'page') {
  const cleaned = String(value ?? '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function getExtensionForFormat(format) {
  if (format === 'jpeg') return 'jpg';
  if (format === 'webp') return 'webp';
  return 'png';
}

export function getMimeForFormat(format) {
  if (format === 'jpeg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  return 'image/png';
}

export function formatFilename(template, meta = {}, now = new Date()) {
  const tpl = (template || DEFAULT_SETTINGS.filenameTemplate).trim();
  let domain = 'page';
  try {
    if (meta.url) {
      domain = new URL(meta.url).hostname.replace(/^www\./, '') || 'page';
    }
  } catch {
    domain = 'page';
  }

  const pad = (n) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

  const replacements = {
    '{domain}': sanitizeFilenamePart(domain, 'page'),
    '{title}': sanitizeFilenamePart(meta.title, 'untitled'),
    '{mode}': sanitizeFilenamePart(meta.mode, 'capture'),
    '{date}': date,
    '{time}': time
  };

  let name = tpl;
  for (const [token, val] of Object.entries(replacements)) {
    name = name.replaceAll(token, val);
  }

  name = sanitizeFilenamePart(name, `screenshot-${date}-${time}`);
  const extName = getExtensionForFormat(meta.format);
  return `${name}.${extName}`;
}

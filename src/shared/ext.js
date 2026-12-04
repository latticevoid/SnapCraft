export const ext = globalThis.browser ?? globalThis.chrome;

export function isFirefox() {
  try {
    return ext?.runtime?.getURL?.('').startsWith('moz-extension://') ?? false;
  } catch {
    return false;
  }
}

export function isRestrictedUrl(url = '') {
  if (!url) return true;
  const restrictedPrefixes = [
    'chrome://',
    'chrome-extension://',
    'moz-extension://',
    'edge://',
    'vivaldi://',
    'brave://',
    'opera://',
    'about:',
    'view-source:',
    'devtools://',
    'data:'
  ];
  if (restrictedPrefixes.some((p) => url.startsWith(p))) {
    return true;
  }
  const restrictedHosts = [
    'https://chrome.google.com/webstore',
    'https://chromewebstore.google.com',
    'https://addons.mozilla.org'
  ];
  return restrictedHosts.some((h) => url.startsWith(h));
}

export async function getActiveTab() {
  const tabs = await ext.tabs.query({ active: true, currentWindow: true });
  return tabs[0] ?? null;
}

export async function setBadge(text = '', color = '#4f46e5', tabId) {
  try {
    const details = tabId ? { text, tabId } : { text };
    await ext.action.setBadgeText(details);
    if (text) {
      await ext.action.setBadgeBackgroundColor(tabId ? { color, tabId } : { color });
    }
  } catch {
    // Ignore if tab was closed
  }
}

export function applyTheme(theme = 'system') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'system') {
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = prefersDark ? 'dark' : 'light';
  } else {
    root.dataset.theme = theme;
  }
}

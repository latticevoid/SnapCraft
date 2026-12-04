import { applyTheme, ext, getActiveTab, isRestrictedUrl } from '../shared/ext.js';
import { getSettings, saveSettings } from '../shared/settings.js';

const statusText = document.getElementById('status-text');
const urlDot = document.getElementById('url-dot');
const urlText = document.getElementById('url-text');
const urlPill = document.querySelector('.url-pill');

const primaryBtn = document.getElementById('primary-capture');
const heroIcon = document.getElementById('hero-icon');
const heroLabel = document.getElementById('hero-label');
const heroHint = document.getElementById('hero-hint');

const formatSelect = document.getElementById('format-select');
const afterSelect = document.getElementById('after-select');
const delayButtons = document.querySelectorAll('#delay-group .mini-btn');
const dockButtons = document.querySelectorAll('.dock-btn');

const MODES = {
  visible: {
    label: 'Capture Visible Area',
    hint: 'Captures the current viewport • Alt+Shift+V',
    needsScript: false
  },
  area: {
    label: 'Select Area',
    hint: 'Drag & resize any region • Alt+Shift+A',
    needsScript: true
  },
  element: {
    label: 'Select Element',
    hint: 'Hover & click any page element',
    needsScript: true
  },
  full: {
    label: 'Capture Full Page',
    hint: 'Auto-scrolls & stitches the whole page • Alt+Shift+F',
    needsScript: true
  }
};

let activeTab = null;
let selectedMode = 'full';
let selectedDelay = 0;

function renderModeState() {
  const cfg = MODES[selectedMode];
  const restricted = !activeTab || isRestrictedUrl(activeTab.url);

  let activeSvg = null;
  for (const btn of dockButtons) {
    const isActive = btn.dataset.mode === selectedMode;
    btn.classList.toggle('active', isActive);
    if (isActive) {
      activeSvg = btn.querySelector('svg');
    }
  }

  if (activeSvg) {
    const cloned = activeSvg.cloneNode(true);
    cloned.setAttribute('width', '17');
    cloned.setAttribute('height', '17');
    heroIcon.replaceChildren(cloned);
  }
  primaryBtn.classList.toggle('disabled-state', restricted);
  primaryBtn.disabled = restricted;

  if (restricted) {
    statusText.textContent = "This page can't be captured";
    heroLabel.textContent = 'Open a website first';
    heroHint.textContent = 'Open a regular website to take a screenshot.';
  } else {
    statusText.textContent = 'Ready to capture';
    heroLabel.textContent = cfg.label;
    heroHint.textContent = cfg.hint;
  }
}

async function init() {
  const [settings, tab] = await Promise.all([getSettings(), getActiveTab()]);
  activeTab = tab;

  applyTheme(settings.theme);
  formatSelect.value = settings.format;
  afterSelect.value = settings.afterCapture;

  const url = tab?.url || 'No active tab';
  const restricted = !tab || isRestrictedUrl(url);
  urlText.textContent = url;
  urlPill.title = url;
  urlDot.classList.toggle('restricted', restricted);

  renderModeState();

  for (const btn of dockButtons) {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode;
      renderModeState();
    });
  }

  for (const btn of delayButtons) {
    btn.addEventListener('click', () => {
      selectedDelay = Number(btn.dataset.delay) || 0;
      for (const b of delayButtons) {
        b.classList.toggle('active', b === btn);
      }
    });
  }

  formatSelect.addEventListener('change', () => saveSettings({ format: formatSelect.value }));
  afterSelect.addEventListener('change', () => saveSettings({ afterCapture: afterSelect.value }));

  document.getElementById('theme-toggle').addEventListener('click', async () => {
    const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    await saveSettings({ theme: next });
  });

  document.getElementById('open-options').addEventListener('click', () => {
    ext.runtime.openOptionsPage();
    window.close();
  });

  document.getElementById('close-popup').addEventListener('click', () => window.close());

  primaryBtn.addEventListener('click', triggerCapture);
}

async function triggerCapture() {
  if (!activeTab) return;

  const messageMap = {
    visible: { type: 'CAPTURE_VISIBLE', tabId: activeTab.id, delaySeconds: selectedDelay },
    area: { type: 'START_AREA_SELECT', tabId: activeTab.id, mode: 'region' },
    element: { type: 'START_AREA_SELECT', tabId: activeTab.id, mode: 'element' },
    full: { type: 'CAPTURE_FULL_PAGE', tabId: activeTab.id, delaySeconds: selectedDelay }
  };

  const payload = messageMap[selectedMode];
  if (!payload) return;

  const sendPromise = ext.runtime.sendMessage(payload);
  if (selectedMode === 'area' || selectedMode === 'element' || selectedDelay > 0 || selectedMode === 'full') {
    sendPromise.catch(() => {});
    window.close();
    return;
  }

  const res = await sendPromise;
  if (res && res.ok === false) {
    statusText.textContent = res.error || 'Capture failed';
  } else {
    window.close();
  }
}

init();

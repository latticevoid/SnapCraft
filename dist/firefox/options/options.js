import { applyTheme } from '../shared/ext.js';
import { formatFilename, getSettings, resetSettings, saveSettings } from '../shared/settings.js';

const saveStatus = document.getElementById('save-status');
const qualityLabel = document.getElementById('quality-label');
const delayLabel = document.getElementById('delay-label');
const filenamePreview = document.getElementById('filename-preview');

const fields = [
  'format',
  'quality',
  'captureScale',
  'afterCapture',
  'saveAs',
  'filenameTemplate',
  'fullPageDelay',
  'hideFixedHeaders',
  'hideScrollbars',
  'showCrosshairs',
  'showDimensions',
  'enableElementSnap',
  'theme'
];

function flashSaved() {
  saveStatus.classList.add('visible');
  clearTimeout(flashSaved._t);
  flashSaved._t = setTimeout(() => saveStatus.classList.remove('visible'), 1200);
}

function updatePreview() {
  const tpl = document.getElementById('filenameTemplate').value;
  const fmt = document.getElementById('format').value;
  filenamePreview.textContent = formatFilename(tpl, {
    url: 'https://example.com/docs',
    title: 'Example Docs',
    mode: 'full',
    format: fmt
  });
}

function populate(settings) {
  for (const id of fields) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.type === 'checkbox') {
      el.checked = Boolean(settings[id]);
    } else {
      el.value = settings[id];
    }
  }
  qualityLabel.textContent = `${settings.quality}%`;
  delayLabel.textContent = `${settings.fullPageDelay}ms`;
  applyTheme(settings.theme);
  updatePreview();
}

async function init() {
  const settings = await getSettings();
  populate(settings);

  for (const id of fields) {
    const el = document.getElementById(id);
    if (!el) continue;
    const eventName = el.type === 'range' || el.type === 'text' ? 'input' : 'change';
    el.addEventListener(eventName, async () => {
      const value = el.type === 'checkbox'
        ? el.checked
        : el.type === 'range'
          ? Number(el.value)
          : el.value;

      if (id === 'quality') qualityLabel.textContent = `${value}%`;
      if (id === 'fullPageDelay') delayLabel.textContent = `${value}ms`;
      if (id === 'theme') applyTheme(value);

      await saveSettings({ [id]: value });
      updatePreview();
      flashSaved();
    });
  }

  document.getElementById('reset-btn').addEventListener('click', async () => {
    const defaults = await resetSettings();
    populate(defaults);
    flashSaved();
  });
}

init();

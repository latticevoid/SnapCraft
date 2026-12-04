import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { buildManifest } from '../scripts/build.mjs';
import { formatFilename, sanitizeFilenamePart } from '../src/shared/settings.js';
import { computeCropPixels, computeStitchDimensions } from '../src/shared/image.js';
import { isRestrictedUrl } from '../src/shared/ext.js';

test('buildManifest produces valid Chrome MV3 and Firefox MV3 manifests from single base', () => {
  const base = JSON.parse(fs.readFileSync(path.resolve('src/manifest.base.json'), 'utf8'));

  const chrome = buildManifest(base, 'chrome');
  assert.equal(chrome.manifest_version, 3);
  assert.equal(chrome.background.service_worker, 'background/index.js');
  assert.equal(chrome.background.type, 'module');
  assert.equal(chrome.background.scripts, undefined);
  assert.equal(chrome.browser_specific_settings, undefined);

  const firefox = buildManifest(base, 'firefox');
  assert.equal(firefox.manifest_version, 3);
  assert.deepEqual(firefox.background.scripts, ['background/index.js']);
  assert.equal(firefox.background.type, 'module');
  assert.equal(firefox.background.service_worker, undefined);
  assert.ok(firefox.browser_specific_settings?.gecko?.id);
  assert.ok(firefox.browser_specific_settings?.gecko_android?.strict_min_version);
});

test('formatFilename replaces tokens, sanitizes invalid characters, and sets extension', () => {
  const fixedDate = new Date(2026, 10, 29, 14, 5, 9);
  const name = formatFilename(
    'snap-{domain}-{title}-{mode}-{date}-{time}',
    {
      url: 'https://www.example.com/path?a=1',
      title: 'Hello: World / Test?',
      mode: 'full',
      format: 'jpeg'
    },
    fixedDate
  );
  assert.equal(name, 'snap-example.com-Hello-World-Test-full-2026-11-29-14-05-09.jpg');
});

test('sanitizeFilenamePart falls back when empty', () => {
  assert.equal(sanitizeFilenamePart('***///', 'fallback'), 'fallback');
});

test('computeCropPixels scales by DPR and clamps within image bounds', () => {
  const res = computeCropPixels({ x: 10, y: 20, width: 100, height: 50, dpr: 2 }, 1920, 1080);
  assert.deepEqual(res, { sx: 20, sy: 40, sw: 200, sh: 100 });

  const clamped = computeCropPixels({ x: 950, y: 500, width: 100, height: 100, dpr: 2 }, 1920, 1080);
  assert.deepEqual(clamped, { sx: 1900, sy: 1000, sw: 20, sh: 80 });
});

test('computeStitchDimensions clamps oversized canvases safely', () => {
  const normal = computeStitchDimensions(1280, 3000, 2, 'native');
  assert.equal(normal.width, 2560);
  assert.equal(normal.height, 6000);
  assert.equal(normal.scaled, false);

  const huge = computeStitchDimensions(1280, 20000, 2, 'native');
  assert.ok(huge.height <= 16384);
  assert.equal(huge.scaled, true);
});

test('isRestrictedUrl identifies browser internal and store pages', () => {
  assert.equal(isRestrictedUrl('chrome://settings'), true);
  assert.equal(isRestrictedUrl('chrome://vivaldi-webui/startpage'), true);
  assert.equal(isRestrictedUrl('vivaldi://startpage'), true);
  assert.equal(isRestrictedUrl('about:config'), true);
  assert.equal(isRestrictedUrl('https://chromewebstore.google.com/detail/xyz'), true);
  assert.equal(isRestrictedUrl('https://addons.mozilla.org/en-US/firefox/'), true);
  assert.equal(isRestrictedUrl('https://example.com'), false);
});

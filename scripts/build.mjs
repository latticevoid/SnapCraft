import fs from 'node:fs';
import path from 'node:path';

const SRC_DIR = path.resolve('src');
const DIST_DIR = path.resolve('dist');

function copyDir(src, dest, exclude = new Set()) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (exclude.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath, exclude);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export function buildManifest(baseManifest, target) {
  const manifest = structuredClone(baseManifest);

  if (target === 'chrome') {
    manifest.background = {
      service_worker: 'background/index.js',
      type: 'module'
    };
    manifest.minimum_chrome_version = '109';
  } else if (target === 'firefox') {
    manifest.background = {
      scripts: ['background/index.js'],
      type: 'module'
    };
    manifest.browser_specific_settings = {
      gecko: {
        id: 'snapcraft@extension.local',
        strict_min_version: '140.0',
        data_collection_permissions: {
          required: ['none']
        }
      },
      gecko_android: {
        strict_min_version: '142.0'
      }
    };
  } else {
    throw new Error(`Unknown build target: ${target}`);
  }

  return manifest;
}

function main() {
  const basePath = path.join(SRC_DIR, 'manifest.base.json');
  const baseManifest = JSON.parse(fs.readFileSync(basePath, 'utf8'));

  fs.rmSync(DIST_DIR, { recursive: true, force: true });

  for (const target of ['chrome', 'firefox']) {
    const outDir = path.join(DIST_DIR, target);
    copyDir(SRC_DIR, outDir, new Set(['manifest.base.json']));
    const targetManifest = buildManifest(baseManifest, target);
    fs.writeFileSync(
      path.join(outDir, 'manifest.json'),
      JSON.stringify(targetManifest, null, 2) + '\n',
      'utf8'
    );
    console.log(`Built ${target} -> ${outDir}`);
  }
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('build.mjs')) {
  main();
}

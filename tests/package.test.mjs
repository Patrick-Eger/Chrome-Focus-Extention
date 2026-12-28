import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checks } from './helpers/check.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('store package', async (t) => {
  const ck = checks(t);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-desk-'));
  const zip = path.join(dir, 'package.zip');
  let packed;
  try {
    execFileSync(path.join(root, 'scripts/package.sh'), [zip], { stdio: 'pipe' });
    packed = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const has = (file) => packed.includes(file);
  const manifest = JSON.parse(read('manifest.json'));

  ck('the manifest sits at the top of the ZIP', has('manifest.json'));

  const entryPoints = [manifest.background.service_worker, manifest.action.default_popup,
    manifest.side_panel.default_path, manifest.chrome_url_overrides.newtab,
    ...manifest.web_accessible_resources.flatMap((entry) => entry.resources)];
  const missingEntries = entryPoints.filter((file) => !has(file));
  ck('every manifest entry point is packed', missingEntries.length === 0, missingEntries.join(', '));

  const refs = packed.filter((file) => file.endsWith('.html')).flatMap((file) => (
    [...read(file).matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"#]+)"/g)].map((m) => m[1])));
  const missingRefs = refs.filter((ref) => !/^(?:https?:|data:)/.test(ref) && !has(ref));
  ck('every file a page loads is packed', refs.length > 0 && missingRefs.length === 0, missingRefs.join(', '));
  const remote = refs.filter((ref) => /^https?:/.test(ref));
  ck('no page loads a file from the network', remote.length === 0, remote.join(', '));

  const images = packed.filter((file) => file.endsWith('.js'))
    .flatMap((file) => [...read(file).matchAll(/['"](images\/[^'"]+)['"]/g)].map((m) => m[1]));
  const missingImages = images.filter((file) => !has(file));
  ck('every image named in a script is packed', images.length > 0 && missingImages.length === 0, missingImages.join(', '));

  ck('the store icon is declared', Boolean(manifest.icons['128']));
  for (const [size, file] of Object.entries(manifest.icons)) {
    // Width and height sit at fixed offsets in the PNG header.
    const png = fs.readFileSync(path.join(root, file));
    const actual = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
    ck(`the ${size}px icon is packed at its real size`, has(file) && actual === `${size}x${size}`, actual);
  }

  const stray = packed.filter((file) => /^(?:tests|artifacts|scripts|\.)/.test(file) || file.endsWith('.md'));
  ck('nothing from development is packed', stray.length === 0, stray.join(', '));
  await ck.settled();
});

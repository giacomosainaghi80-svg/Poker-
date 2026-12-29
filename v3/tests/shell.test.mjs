import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { test } from 'node:test';

const ROOT = new URL('../', import.meta.url);
const text = async path => readFile(new URL(path, ROOT), 'utf8');

test('V3 has every public runtime asset', async () => {
  const required = [
    'index.html', 'cash.html', 'point.html',
    'styles.css', 'cash-v3.css', 'point-v3.css', 'manifest.webmanifest', 'sw.js',
    'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
    'src/register-sw.js', 'src/home.js', 'src/lib.js',
    'src/core/odds.js', 'src/core/engine.js', 'src/core/dealer.js', 'src/core/stats.js', 'src/core/sync.js',
  ];
  for (const file of required) {
    const info = await stat(new URL(file, ROOT));
    assert.ok(info.isFile(), `${file} should exist`);
    assert.ok(info.size > 0, `${file} should not be empty`);
  }
});

test('live active-hand layout is constrained to the dynamic viewport', async () => {
  const css = await text('cash-v3.css');
  assert.match(css, /body\.v3-active-hand[\s\S]*height:\s*var\(--poker-vh, 100dvh\)/);
  assert.match(css, /body\.v3-active-hand[\s\S]*overflow:\s*hidden/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /#app > \.toprow[\s\S]*max-height:33dvh/);
  assert.match(css, /@media\s*\(max-height:\s*720px\)/);
});

test('V3 public runtime does not reuse a V2 local-storage namespace', async () => {
  const sources = await Promise.all([text('src/home.js'), text('sw.js')]);
  assert.doesNotMatch(sources.join('\n'), /pokerV2|pokerScoreV2/);
});

test('service worker caches only the V3 public shell', async () => {
  const sw = await text('sw.js');
  assert.match(sw, /poker-score-v3-shell-/);
  assert.match(sw, /url\.origin\s*!==\s*self\.location\.origin/);
  assert.match(sw, /url\.pathname\.includes\('\/v3\/'\)/);
  assert.doesNotMatch(sw, /prototype|src\/app\.js|src\/demo-state\.js/);
  assert.doesNotMatch(sw, /firebase|databaseURL|private\//i);
});

test('manifest starts and remains within V3', async () => {
  const manifest = JSON.parse(await text('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
});

test('service worker is network-first online with offline shell fallback and update checks', async () => {
  const sw = await text('sw.js');
  const register = await text('src/register-sw.js');
  assert.match(sw, /fetch\(event\.request, \{ cache: 'no-store' \}\)/);
  assert.match(sw, /catch\(\(\) => caches\.match/);
  assert.match(sw, /caches\.match\(event\.request, \{ ignoreSearch: true \}\)/);
  assert.doesNotMatch(sw, /caches\.match\(event\.request\)\.then\(\(cached\) => cached \|\| fetch/);
  assert.match(register, /updateViaCache: 'none'/);
  assert.match(register, /registration\.update\(\)/);
  assert.match(register, /A new Poker Score version is ready/);
});

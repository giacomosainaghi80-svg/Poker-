import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { test } from 'node:test';

const ROOT = new URL('../', import.meta.url);
const text = async (path) => readFile(new URL(path, ROOT), 'utf8');

test('V3 has every public shell asset', async () => {
  const required = [
    'index.html', 'prototype.html', 'cash.html', 'point.html',
    'styles.css', 'cash-v3.css', 'point-v3.css', 'all-in-show.css', 'manifest.webmanifest', 'sw.js',
    'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
    'src/register-sw.js', 'src/home.js', 'src/app.js', 'src/demo-state.js', 'src/lib.js', 'src/all-in-show.js',
    'src/core/odds.js', 'src/core/engine.js', 'src/core/dealer.js', 'src/core/stats.js', 'src/core/sync.js',
  ];
  for (const file of required) {
    const info = await stat(new URL(file, ROOT));
    assert.ok(info.isFile(), `${file} should exist`);
    assert.ok(info.size > 0, `${file} should not be empty`);
  }
});

test('active-hand layout is constrained to the dynamic viewport', async () => {
  const css = await text('styles.css');
  assert.match(css, /\.hand-screen\s*\{[\s\S]*height:\s*100dvh/);
  assert.match(css, /\.hand-screen\s*\{[\s\S]*overflow:\s*hidden/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /@media\s*\(max-height:\s*720px\)/);
  assert.match(css, /@media\s*\(max-height:\s*610px\)/);
  assert.match(css, /\.hero-cards \.playing-card\s*\{[\s\S]*width:\s*clamp\(58px,\s*16vw,\s*68px\)/);
  assert.match(css, /width:\s*clamp\(43px,\s*12\.5vw,\s*58px\)/);
});

test('V3 does not reuse a V2 local-storage namespace', async () => {
  const sources = await Promise.all([
    text('src/app.js'), text('src/demo-state.js'), text('src/all-in-show.js'), text('sw.js'),
  ]);
  assert.doesNotMatch(sources.join('\n'), /pokerV2|pokerScoreV2/);
});

test('service worker caches only the V3 public shell', async () => {
  const sw = await text('sw.js');
  assert.match(sw, /poker-score-v3-shell-/);
  assert.match(sw, /url\.origin\s*!==\s*self\.location\.origin/);
  assert.match(sw, /url\.pathname\.includes\('\/v3\/'\)/);
  assert.doesNotMatch(sw, /firebase|databaseURL|private\//i);
});

test('manifest starts and remains within V3', async () => {
  const manifest = JSON.parse(await text('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
});

test('prototype includes the agreed review and Rail Mode entry points', async () => {
  const app = await text('src/app.js');
  assert.match(app, /Rail Mode request/);
  assert.match(app, /Session statistics/);
  assert.match(app, /Action replay/);
  assert.match(app, /Preview All-in Show/);
});

test('prototype exposes three independently selectable layouts', async () => {
  const app = await text('src/app.js');
  const css = await text('styles.css');
  assert.match(app, /balanced/);
  assert.match(app, /table/);
  assert.match(app, /action/);
  assert.match(app, /pokerV3TestPrototypeDesign/);
  assert.match(css, /\.design-table/);
  assert.match(css, /\.design-action/);
  assert.match(css, /\.design-lab/);
});

test('misclick safeguards and version switches are present', async () => {
  const app = await text('src/app.js');
  const css = await text('styles.css');
  const v2 = await readFile(new URL('../../v2/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /Call any/);
  assert.match(app, /Call \$\{formatChips\(demoTable\.decision\.toCall\)\} or less/);
  assert.match(app, /window\.setTimeout\([\s\S]*500/);
  assert.match(app, /pressedToken !== actionToken\(\)/);
  assert.match(app, /Review all-in/);
  assert.match(css, /\.action-button\.raise\s*\{\s*grid-column:\s*1 \/ -1/);
  assert.match(app, /href="\.\.\/v2\/"/);
  assert.match(v2, /href="\.\.\/v3\/"/);
});

test('service worker is network-first online with offline shell fallback and update checks', async () => {
  const sw = await text('sw.js');
  const register = await text('src/register-sw.js');
  assert.match(sw, /fetch\(event\.request, \{ cache: 'no-store' \}\)/);
  assert.match(sw, /catch\(\(\) => caches\.match/);
  assert.doesNotMatch(sw, /caches\.match\(event\.request\)\.then\(\(cached\) => cached \|\| fetch/);
  assert.match(register, /updateViaCache: 'none'/);
  assert.match(register, /registration\.update\(\)/);
  assert.match(register, /A new Poker Score version is ready/);
});

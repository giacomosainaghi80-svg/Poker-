'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..', '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const cash = read('v3/cash.html');
const css = read('v3/cash-v3.css');
const sw = read('v3/sw.js');

const assets = [
  'table-casino.svg','table-clockwork.svg','table-wonderland.svg',
  'casino-arrival-real.webp','casino-predators-real.webp','casino-highroller-real.webp',
  'clockwork-calibration-real.webp','clockwork-pressure-real.webp','clockwork-verdict-real.webp',
  'wonderland-tea-real.webp','wonderland-queen-real.webp','wonderland-abyss-real.webp',
  'cardback-casino-red.svg','cardback-casino-blue.svg','cardback-casino-prestige.svg',
  'cardback-clockwork-brass.svg','cardback-clockwork-cyan.svg','cardback-clockwork-enamel.svg',
  'cardback-wonderland-checker.svg','cardback-wonderland-queen.svg','cardback-wonderland-cat.svg',
];

test('stable V3 loads and uses the shared story selector', () => {
  assert.match(cash, /<script src="src\/theme-story\.js"><\/script>/);
  assert.match(cash, /TS = PokerThemeStory/);
  assert.match(cash, /function productionStorySelection/);
  assert.match(cash, /currentStats\(\)/);
  assert.match(cash, /themeAllInHand/);
  assert.match(cash, /table-tone-/);
});

test('stable table and full-screen scenes use realistic chapter art', () => {
  for (const asset of assets) {
    assert.ok(fs.existsSync(path.join(root, 'v3', 'themes', asset)), asset);
    assert.match(css, new RegExp(asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), asset);
    assert.match(sw, new RegExp(asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), asset);
  }
  assert.match(css, /ta-piston/);
  assert.match(css, /ta-organic/);
  assert.match(css, /ta-oil/);
  assert.match(css, /table-clockwork\.svg/);
});

test('PWA shell advances and caches the story module', () => {
  assert.match(sw, /poker-score-v3-shell-38/);
  assert.match(sw, /\.\/src\/theme-story\.js/);
});

test('story promotion adds no Firebase path or event type', () => {
  const storyBlock = cash.slice(cash.indexOf('function themeAllInHand'), cash.indexOf('function chaosMask'));
  assert.doesNotMatch(storyBlock, /send\s*\(|act\s*\(|v3\/tables|firebase|joinCodes|claims/);
  assert.doesNotMatch(read('v3/src/theme-story.js'), /firebase|fetch\s*\(|WebSocket|EventSource/);
});

test('production sequence keeps normal all-in view and restores the dedicated river stage', () => {
  assert.match(cash, /case 'allin': scenicBeat\('allin'\)/);
  assert.doesNotMatch(cash, /case 'allin': scenicStage\('open'/);
  assert.match(cash, /!idle && d\.runout && d\.board\.length === 5 && seenBefore === 4/);
  assert.match(cash, /cx\.riverShown=true/);
  assert.match(cash, /if \(liveRiverHeld\) m = Object\.assign\(m, \{ board: d\.board\.slice\(0, 4\)/);
});

test('stable V3 derives card backs from shared table identity and completed all-ins', () => {
  assert.match(cash, /TS\.cardBack\(style,table,story\.allInsSeen\|\|0\)/);
  assert.match(cash, /dataset\.cardBack=back\.key/);
  assert.match(css, /data-card-back=casino-prestige/);
  assert.match(css, /data-card-back=clockwork-brass/);
  assert.match(css, /data-card-back=wonderland-cat/);
});

test('stable visual fixes protect ordinary-play readability', () => {
  assert.match(css, /body\.table-world #tableArt \{ --ta-art:1;--ta-veil:\.16; \}/);
  assert.match(css, /body\.table-world \.bar \{ background:linear-gradient/);
  assert.match(css, /body\.table-style-wonderland \.toprow \{ background-image:radial-gradient/);
  assert.match(css, /scene-clockwork \.scene-frame \{ background:radial-gradient/);
});

test('new-table setup hides unpolished themes without breaking legacy tables', () => {
  assert.match(cash, /const POLISHED_SCENIC_STYLES = \['casino', 'wonderland', 'clockwork'\]/);
  assert.match(cash, /\['random'\]\.concat\(POLISHED_SCENIC_STYLES\)/);
  assert.match(cash, /return POLISHED_SCENIC_STYLES\[n\[0\] % POLISHED_SCENIC_STYLES\.length\]/);
  assert.match(cash, /casino:'Private Casino'/);
  assert.match(cash, /clockwork:'Clockwork'/);
  assert.match(cash, /game && SCENIC_STYLES\.includes\(game\.sceneStyle\)/);
  assert.doesNotMatch(cash, /\['random'\]\.concat\(SCENIC_STYLES\)/);
});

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
  assert.match(sw, /poker-score-v3-shell-35/);
  assert.match(sw, /\.\/src\/theme-story\.js/);
});

test('story promotion adds no Firebase path or event type', () => {
  const storyBlock = cash.slice(cash.indexOf('function themeAllInHand'), cash.indexOf('function chaosMask'));
  assert.doesNotMatch(storyBlock, /send\s*\(|act\s*\(|v3\/tables|firebase|joinCodes|claims/);
  assert.doesNotMatch(read('v3/src/theme-story.js'), /firebase|fetch\s*\(|WebSocket|EventSource/);
});

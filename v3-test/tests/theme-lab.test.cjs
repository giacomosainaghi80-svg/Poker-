'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..', '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

const html = read('v3/theme-lab.html');
const script = read('v3/src/theme-lab.js');
const css = read('v3/theme-lab.css');
const build = read('tools/build-v3-test.js');
const spec = read('v3/THEME_WORLDS_SPEC.md');

const variants = [
  'casino-arrival', 'casino-predators', 'casino-highroller',
  'clockwork-calibration', 'clockwork-pressure', 'clockwork-verdict',
  'skybound-dawn', 'skybound-ruins', 'skybound-depths',
  'dystopia-market', 'dystopia-broadcast', 'dystopia-maze',
];

test('Theme Lab is Firebase-free and blocks runtime connections', () => {
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html + script, /firebase-app|firebase-database|gstatic|WebSocket|EventSource/i);
  assert.doesNotMatch(script, /\bfetch\s*\(/);
  assert.doesNotMatch(script, /\.innerHTML\s*=/);
});

test('Theme Lab exposes every approved tuning control', () => {
  for (const id of ['theme','treatment','variant','scenario','storyTone','previousTone','allInsSeen','tableScale','tableArt','moment','level','art','dark','glow','texture','particles','motion','speed','copy','emoji','reduced','autoCalm','sound','volume','saveConfig','copyConfig','resetConfig']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(script, /pokerV3TestThemeLab/);
  assert.match(script, /requestAnimationFrame\(frame\)/);
  assert.match(css, /data-treatment=compare/);
  assert.match(css, /fallback-reduced/);
  assert.match(css, /fallback-static/);
  assert.match(css, /#lab\.reduced \*::before/);
  assert.match(css, /#lab\.reduced \*::after/);
  assert.match(css, /:has\(\.scene:not\(\[hidden\]\)\) \.ambient/);
  assert.match(css, /fallback-reduced\[data-theme=skybound\]/);
  assert.match(css, /fallback-reduced\[data-theme=dystopia\]/);
  assert.match(css, /data-theme=dystopia\] \.scene-mechanics \{ display:none/);
  assert.match(script, /function updateWatchTarget/);
});

test('every expanded world has three vector and three realistic candidates', () => {
  for (const name of variants) {
    const vector = path.join(root, 'v3', 'themes', name + '.svg');
    const realSource = path.join(root, 'v3', 'themes', name + '-real.svg');
    const realWebp = path.join(root, 'v3', 'themes', name + '-real.webp');
    assert.ok(fs.existsSync(vector), name + ' vector');
    assert.ok(fs.existsSync(realSource), name + ' realistic source');
    assert.ok(fs.existsSync(realWebp), name + ' WebP');
    assert.ok(fs.statSync(realWebp).size > 10000, name + ' WebP has content');
    assert.match(script, new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('story chapters have themed tables and realistic Wonderland assets', () => {
  for (const name of ['table-casino.svg','table-clockwork.svg','table-wonderland.svg','table-skybound.svg','table-dystopia.svg','wonderland-tea-real.webp','wonderland-queen-real.webp','wonderland-abyss-real.webp']) {
    assert.ok(fs.existsSync(path.join(root, 'v3', 'themes', name)), name);
  }
  assert.ok(fs.existsSync(path.join(root, 'v3', 'src', 'theme-story.js')));
  assert.match(html, /src\/core\/odds\.js/);
  assert.match(html, /src\/theme-story\.js/);
  assert.match(script, /PokerThemeStory/);
  assert.match(script, /PokerOdds/);
});

test('stable navigation stays unchanged and V3 Test gains the lab', () => {
  const stableHome = read('v3/src/home.js');
  assert.doesNotMatch(stableHome, /theme-lab/);
  assert.match(build, /href: 'theme-lab\.html'/);
  assert.match(build, /All-in Show Theme Lab/);
});

test('the world specification records approved variants and safety rules', () => {
  for (const phrase of ['The Arrival','The Sharks','The High Roller','Calibration','Pressure','Verdict','about 12 seconds','about 19 seconds','about 28 seconds','Firebase-free']) assert.match(spec, new RegExp(phrase));
});

test('Theme Lab full sequence returns to normal probabilities between major moments', () => {
  assert.match(script, /showNormalRunout\('flop'\)/);
  assert.match(script, /showNormalRunout\('turn'\)/);
  assert.match(script, /showNormalRunout\('river'\)/);
  assert.match(script, /showMoment\('river',true\)/);
  assert.match(script, /showMoment\('showdown',true\)/);
});

test('all custom card backs are available to Theme Lab', () => {
  for (const name of ['casino-red','casino-blue','casino-prestige','clockwork-brass','clockwork-cyan','clockwork-enamel','wonderland-checker','wonderland-queen','wonderland-cat','skybound-sapphire','skybound-ember','skybound-ivory','dystopia-cyan','dystopia-surveillance','dystopia-signal']) {
    assert.ok(fs.existsSync(path.join(root,'v3','themes','cardback-'+name+'.svg')),name);
  }
  assert.match(script,/Story\.cardBack/);
});

test('quiet preview stays quiet and singular winner copy says WINS', () => {
  assert.match(script, /showMoment\(inputs\.moment\.value\)/);
  assert.doesNotMatch(script, /inputs\.moment\.value==='quiet'\?'allin'/);
  assert.match(script, /winnerNames\.length===1\?' WINS':' WIN'/);
});

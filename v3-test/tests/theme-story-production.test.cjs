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
  assert.match(sw, /poker-score-v3-shell-40/);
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
  assert.match(cash, /TS\.cardBack\(style==='neonlab'\?'dystopia':style,table,story\.allInsSeen\|\|0\)/);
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
  assert.match(cash, /const POLISHED_SCENIC_STYLES = \['casino', 'wonderland', 'clockwork', 'skybound', 'neonlab'\]/);
  assert.match(cash, /\['random'\]\.concat\(POLISHED_SCENIC_STYLES\)/);
  assert.match(cash, /return POLISHED_SCENIC_STYLES\[n\[0\] % POLISHED_SCENIC_STYLES\.length\]/);
  assert.match(cash, /casino:'Private Casino'/);
  assert.match(cash, /clockwork:'Clockwork'/);
  assert.match(cash, /game && SCENIC_STYLES\.includes\(game\.sceneStyle\)/);
  assert.doesNotMatch(cash, /\['random'\]\.concat\(SCENIC_STYLES\)/);
});

test('mid-hand swing events stay on the table and river shows use world assets', () => {
  assert.match(cash, /case 'comeback': case 'suckout': case 'badbeat': case 'rivered':[\s\S]*scenicBeat\(m\.type\); scenicAmbient\(\); break/);
  assert.doesNotMatch(cash, /case 'comeback':[\s\S]{0,240}scenicStage\('shock'/);
  assert.match(cash, /river-theme-' \+ scenic\.family/);
  for (const asset of ['casino-back.svg','casino-fin.svg','clockwork-ring.svg','clockwork-gear.svg','wonderland-eyes.svg','wonderland-grin.svg']) assert.match(css,new RegExp(asset.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
});

test('Run it twice has a local animation skip without a new game event', () => {
  assert.match(cash, /id:'btnSkipRunTwice'/);
  assert.match(cash, /skipRunTwiceAnimations\(d\.handNo\)/);
  assert.match(cash, /ui\.skipRunTwiceHand===hand/);
  assert.doesNotMatch(cash, /act\('skipRunTwice|send\('skipRunTwice/);
});

test('Deal queued has a hard cap and a second-tap override', () => {
  assert.match(cash, /const CHAOS_DEAL_CAP=\[0,10000,16000,25000\]/);
  assert.match(cash, /if \(ui\.dealQueued === handNo\) \{ ui\.dealQueued=null;ui\.dealQueuedAt=null;CX\.skip\(true\)/);
  assert.match(cash, /Date\.now\(\)<deadline/);
  assert.match(cash, /Deal now \(queued\)/);
});

test('long modals hide the action bar and themed dials are world specific', () => {
  assert.match(cash, /document\.body\.classList\.add\('modal-open'\)/);
  assert.match(cash, /document\.body\.classList\.remove\('modal-open'\)/);
  assert.match(css, /body\.modal-open #app>\.bar/);
  for (const dial of ['dial-casino','dial-clockwork','dial-wonderland']) assert.match(css,new RegExp(dial));
  assert.match(cash, /dialBox\.dataset\.dialTheme=dialTheme/);
});


test('Skybound Oath and Neon Labyrinth are fully wired into stable V3', () => {
  const fs = require('node:fs'), path = require('node:path');
  const root = path.join(__dirname, '..');
  const cash = fs.readFileSync(path.join(root, 'cash.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'cash-v3.css'), 'utf8');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const engine = require('../src/core/engine.js');
  assert.ok(['skybound', 'neonlab', 'dystopia'].every(style => engine.SCENIC_STYLES.includes(style)), 'legacy dystopia stays valid');
  assert.equal(engine.VERSION, 15);
  assert.match(cash, /skybound:\['ta-back'\]/);
  assert.match(cash, /neonlab:\['ta-back'\]/);
  assert.match(cash, /\['casino','clockwork','wonderland','skybound','neonlab'\]\.includes\(style\)/);
  const files = [
    'table-skybound.svg', 'table-dystopia.svg',
    'cardback-skybound-sapphire.svg', 'cardback-skybound-ember.svg', 'cardback-skybound-ivory.svg',
    'cardback-dystopia-cyan.svg', 'cardback-dystopia-surveillance.svg', 'cardback-dystopia-signal.svg',
    'skybound-dawn-real.webp', 'skybound-ruins-real.webp', 'skybound-depths-real.webp',
    'dystopia-market-real.webp', 'dystopia-broadcast-real.webp', 'dystopia-maze-real.webp',
  ];
  files.forEach(file => {
    assert.ok(fs.existsSync(path.join(root, 'themes', file)), file + ' exists');
    assert.ok(sw.includes("'./themes/" + file + "'"), file + ' is precached');
    assert.ok(css.includes('themes/' + file), file + ' is used by the stable CSS');
  });
  ['skybound', 'neonlab'].forEach(world => {
    [0, 1, 2].forEach(v => assert.ok(css.includes('.scene-' + world + '.v' + v + ' .scene-world>*.ta-back'), world + ' scene variant ' + v));
    ['cheerful', 'mild', 'dark', 'horror'].forEach(tone => assert.ok(css.includes('#tableArt[data-world=' + world + '][data-tone=' + tone + ']'), world + ' tone ' + tone));
    assert.ok(css.includes('.dialbox.dial-' + world + '::before'), world + ' dial');
    assert.ok(css.includes('.river-world.' + world + ' .rw-back'), world + ' river');
  });
});


test('winner title uses the right verb for You and shared pots', () => {
  const cash = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'cash.html'), 'utf8');
  assert.match(cash, /m\.name === 'You'/);
  assert.match(cash, /' WIN' : ' WINS'/);
});

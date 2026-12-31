'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const Story = require('../src/theme-story.js');

const base = { seed: 'table-A', handNo: 7, allInsSeen: 1, equitySpread: .08, stackRatio: 1.2, potSignificance: 1, shortStackBB: 55 };

test('the first all-in stays cheerful or mild; later locks have a rare wildcard', () => {
  for (let i = 0; i < 300; i++) {
    const first = Story.chooseTone({ ...base, seed: 'first-' + i, allInsSeen: 1, atRisk: true, bustOut: true, rivered: true });
    assert.ok(first === 'cheerful' || first === 'mild', first);
  }
  let rare = 0;
  for (let i = 0; i < 5000; i++) {
    const signal = Story.signals({ ...base, seed: 'wild-' + i, handNo: i, allInsSeen: 2 });
    if (signal.wildcard) rare++;
  }
  assert.ok(rare >= 175 && rare <= 325, `wildcards: ${rare}`);
});

test('dark and horror normally unlock only after enough history or meaningful harm', () => {
  assert.equal(Story.signals({ allInsSeen: 1 }).darkUnlocked, false);
  assert.equal(Story.signals({ allInsSeen: 3, seed: 'ordinary' }).darkUnlocked, true);
  assert.equal(Story.signals({ allInsSeen: 5, bustOut: true, shortStackBB: 6, seed: 'ordinary' }).horrorUnlocked, true);
  assert.equal(Story.signals({ allInsSeen: 8 }).horrorUnlocked, true);
});

test('dark and horror never jump directly to cheerful', () => {
  assert.equal(Story.transitionAllows('dark', 'cheerful'), false);
  assert.equal(Story.transitionAllows('horror', 'cheerful'), false);
  assert.equal(Story.transitionAllows('horror', 'mild'), false);
  for (let i = 0; i < 100; i++) {
    assert.notEqual(Story.chooseTone({ ...base, seed: 'dark-' + i, allInsSeen: 9, previousTone: 'dark' }), 'cheerful');
    const afterHorror = Story.chooseTone({ ...base, seed: 'horror-' + i, allInsSeen: 9, previousTone: 'horror' });
    assert.ok(afterHorror === 'dark' || afterHorror === 'horror');
  }
});

test('selection is deterministic for the same shared context', () => {
  const context = { ...base, allInsSeen: 6, shortStackBB: 8, bustOut: true, rivered: true, previousTone: 'mild' };
  assert.deepEqual(Story.select('clockwork', context), Story.select('clockwork', context));
});

test('dangerous situations produce more dark results than balanced situations', () => {
  let balancedDark = 0, dangerDark = 0;
  for (let i = 0; i < 500; i++) {
    const common = { ...base, seed: 'sample-' + i, allInsSeen: 7, previousTone: 'mild' };
    const balanced = Story.chooseTone(common);
    const danger = Story.chooseTone({ ...common, shortStackBB: 6, atRisk: true, bustOut: true, lostWhileAhead: true, rivalryLosses: 3, potSignificance: 2.2 });
    if (balanced === 'dark' || balanced === 'horror') balancedDark++;
    if (danger === 'dark' || danger === 'horror') dangerDark++;
  }
  assert.ok(dangerDark > balancedDark * 1.5, `${dangerDark} vs ${balancedDark}`);
});

test('all unlocked tones remain discoverable across seeds', () => {
  const found = new Set();
  for (let i = 0; i < 2000; i++) {
    found.add(Story.chooseTone({ ...base, seed: 'discover-' + i, allInsSeen: 9, shortStackBB: 15, atRisk: true, previousTone: 'mild', seenToneCounts: { cheerful: 5, mild: 5, dark: 5, horror: 0 } }));
  }
  for (const tone of Story.TONES) assert.ok(found.has(tone), tone);
});

test('theme chapters map tone to distinct visual variants', () => {
  assert.equal(Story.CHAPTERS.clockwork.cheerful.variant, 0);
  assert.equal(Story.CHAPTERS.clockwork.dark.variant, 1);
  assert.equal(Story.CHAPTERS.wonderland.horror.variant, 2);
  assert.equal(Story.CHAPTERS.casino.mild.variant, 2);
});

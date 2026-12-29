#!/usr/bin/env node
// Logic tests for the pure functions inside index.html (no browser needed). Requires Node 18+.
// Functions are cut out of the page script by marker text, so keep these markers in sync with the source.
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/<script>\n([\s\S]*)<\/script>/)[1];
const slice = (a, b) => {
  const i = src.indexOf(a), j = src.indexOf(b, i);
  if (i < 0 || j < 0) throw new Error('marker not found: "' + a + '" .. "' + b + '"');
  return src.slice(i, j);
};

const code = [
  "const fmt = n => (Math.round(n * 100) / 100).toString();",
  "const RANKS = '23456789TJQKA';",
  "let state = { players: [] };",
  slice('const VALID', 'const fmt'),            // parseExpr
  slice('const toNum', 'function load()'),      // toNum, normalize
  slice('function sessionNets', 'function renderNights'), // leaderboard
  slice('const r2', 'function updateEntryUi'),  // handProblems, evalEntry
  slice('const B5', 'const activeSlots'),       // hand evaluator + simulate
  slice('const b64u', 'function setShareStatus'), // snapshot encode/decode
  'return { parseExpr, normalize, leaderboard, handProblems, evalEntry, evalHand, simulate, encodeSnapshot, decodeSnapshot, b64u, setState: s => { state = s; }, getState: () => state };',
].join('\n');

const api = new Function('document', code);
let passed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { console.log('  FAIL ' + name + '\n       ' + e.message); process.exitCode = 1; }
};

(async () => {
  const doc = { inputs: [], querySelectorAll() { return this.inputs; } };
  const t = api(doc);
  const id = (r, s) => RANKS.indexOf(r) * 4 + s;
  const RANKS = '23456789TJQKA';
  const entry = (vals, names = ['A', 'B', 'C', 'D']) => {
    doc.inputs = vals.map(v => ({ value: v }));
    t.setState({ players: names });
    return t.evalEntry();
  };

  console.log('Expression parsing');
  await test('sums + and -', () => assert.strictEqual(t.parseExpr('-3 + 6'), 3));
  await test('fold and blank are 0', () => { assert.strictEqual(t.parseExpr('fold'), 0); assert.strictEqual(t.parseExpr(''), 0); });
  await test('rejects junk', () => { for (const s of ['abc', '1 +', '2+-3', '3 * 4', '1;alert(1)']) assert.strictEqual(t.parseExpr(s), null, s); });

  console.log('Hand rules');
  await test('sum must be 0', () => assert.strictEqual(t.handProblems([3, -2, -2]).length, 1));
  await test('one winner ok', () => assert.deepStrictEqual(t.handProblems([5, -3, -2]), []));
  await test('equal positives are a split', () => assert.deepStrictEqual(t.handProblems([3, 3, -6]), []));
  await test('different positives are an error', () => assert.ok(t.handProblems([3, 4, -7]).some(m => m.startsWith('Different'))));

  console.log('Auto-fill');
  await test('-3, fold, blank -> +3', () => { const e = entry(['-3', 'fold', '']); assert.deepStrictEqual(e.resolved, [-3, 0, 3]); assert.deepStrictEqual(e.problems, []); });
  await test('+5, -3, blank -> -2', () => assert.deepStrictEqual(entry(['+5', '-3', '']).resolved, [5, -3, -2]));
  await test('+5, +2, blank -> flagged (two winners)', () => assert.ok(entry(['+5', '+2', '']).problems.length > 0));
  await test('+3, blank, -6 -> split +3', () => { const e = entry(['+3', '', '-6']); assert.deepStrictEqual(e.resolved, [3, 3, -6]); assert.deepStrictEqual(e.problems, []); });
  await test('expressions work', () => assert.deepStrictEqual(entry(['-3 + 6', 'fold', '']).resolved, [3, 0, -3]));
  await test('two blanks: no auto-fill', () => { const e = entry(['-3', '', '', 'fold']); assert.strictEqual(e.auto, null); assert.strictEqual(e.empties.length, 2); });
  await test('invalid entry reported', () => assert.deepStrictEqual(entry(['abc', '', '']).invalid, [0]));

  console.log('State and leaderboard');
  await test('normalize sanitizes', () => {
    const s = t.normalize({ players: ['A', 'B'], hands: [[3, -3], ['x', 1], 'bad'], allIn: '7', flags: 'oops' });
    assert.deepStrictEqual(s.hands, [[3, -3], [0, 1]]);
    assert.strictEqual(s.allIn, 7);
    assert.strictEqual(s.flags.length, 2);
    assert.deepStrictEqual(s.sessions, []);
  });
  await test('leaderboard matches names case-insensitively', () => {
    t.setState(t.normalize({ players: [], sessions: [
      { id: 1, date: '2026-12-01', players: ['Ann', 'Bob'], hands: [[5, -5], [-2, 2]], flags: [[true, false], [false, false]] },
      { id: 2, date: '2026-12-08', players: ['bob ', 'Cy', 'ann'], hands: [[4, -1, -3]], flags: [] },
    ] }));
    const lb = Object.fromEntries(t.leaderboard().map(r => [r.name, r]));
    assert.strictEqual(lb.Bob.net, 1); assert.strictEqual(lb.Bob.nights, 2);
    assert.strictEqual(lb.Ann.net, 0); assert.strictEqual(lb.Ann.allIns, 1);
    assert.strictEqual(lb.Cy.net, -1);
  });

  console.log('Snapshot links');
  await test('round trip incl. unicode', async () => {
    t.setState(t.normalize({ players: ['Zoë', 'Bob'], hands: [[3, -3]], sessions: [] }));
    const back = await t.decodeSnapshot(await t.encodeSnapshot(true));
    assert.strictEqual(back.state.players[0], 'Zoë');
    assert.deepStrictEqual(back.state.hands, [[3, -3]]);
  });
  await test('decompression bomb is refused', async () => {
    const bomb = 'z' + t.b64u(require('zlib').gzipSync(Buffer.alloc(50e6)));
    await assert.rejects(() => t.decodeSnapshot(bomb), /too large/);
  });
  await test('garbage is rejected', async () => { await assert.rejects(() => t.decodeSnapshot('zAAAA')); });

  console.log('Poker engine');
  await test('hand ranking order', () => {
    const rf = t.evalHand([id('A', 0), id('K', 0), id('Q', 0), id('J', 0), id('T', 0), id('2', 1), id('3', 2)]);
    const quad = t.evalHand([id('9', 0), id('9', 1), id('9', 2), id('9', 3), id('2', 0), id('3', 1), id('5', 2)]);
    const fh = t.evalHand([id('9', 0), id('9', 1), id('9', 2), id('5', 3), id('5', 0), id('3', 1), id('2', 2)]);
    const six = t.evalHand([id('2', 0), id('3', 1), id('4', 2), id('5', 3), id('6', 0), id('9', 1), id('K', 2)]);
    const wheel = t.evalHand([id('A', 0), id('2', 1), id('3', 2), id('4', 3), id('5', 0), id('9', 1), id('K', 2)]);
    assert.ok(rf > quad && quad > fh && fh > six && six > wheel);
  });
  await test('AA vs KK about 82.6%', () => {
    const r = t.simulate(2, [[id('A', 0), id('A', 1)], [id('K', 0), id('K', 1)]], [], 40000);
    assert.ok(r.eq[0] > 0.80 && r.eq[0] < 0.85, 'got ' + r.eq[0]);
  });
  await test('AKs vs QQ about 46%', () => {
    const r = t.simulate(2, [[id('A', 0), id('K', 0)], [id('Q', 1), id('Q', 2)]], [], 40000);
    assert.ok(r.eq[0] > 0.43 && r.eq[0] < 0.49, 'got ' + r.eq[0]);
  });

  console.log('\n' + passed + ' tests passed' + (process.exitCode ? ', SOME FAILED' : ''));
})();

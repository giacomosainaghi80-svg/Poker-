const assert = require('node:assert/strict');
const { test } = require('node:test');
const Engine = require('../src/core/engine');
const Odds = require('../src/core/odds');

const baseConfig = {
  players: [
    { name: 'Anna', chips: 1000 },
    { name: 'Luca', chips: 1000 },
    { name: 'Mia', chips: 1000 },
  ],
  sb: 10,
  engineVersion: Engine.VERSION,
};

test('three-handed hand posts blinds, follows turn order, and conserves chips', () => {
  const events = [
    { type: 'init', config: baseConfig },
    { type: 'startHand', t: 1000 },
  ];
  let replay = Engine.replay(events);
  assert.deepEqual(replay.ignored, []);
  assert.equal(replay.state.hand.button, 0);
  assert.equal(replay.state.hand.sbSeat, 1);
  assert.equal(replay.state.hand.bbSeat, 2);
  assert.equal(replay.state.hand.toAct, 0);
  assert.equal(Engine.potTotal(replay.state.hand), 30);
  assert.equal(Engine.chipsTotal(replay.state), 3000);

  events.push({ type: 'action', seat: 0, kind: 'fold' });
  events.push({ type: 'action', seat: 1, kind: 'fold' });
  replay = Engine.replay(events);
  assert.deepEqual(replay.ignored, []);
  assert.equal(replay.state.hand, null);
  assert.equal(replay.state.lastResult.kind, 'uncontested');
  assert.equal(replay.state.lastResult.winner, 2);
  assert.equal(replay.state.players[2].chips, 1010);
  assert.equal(Engine.chipsTotal(replay.state), 3000);
});

test('illegal check facing the big blind is rejected without changing state', () => {
  const replay = Engine.replay([
    { type: 'init', config: baseConfig },
    { type: 'startHand', t: 1000 },
    { type: 'action', seat: 0, kind: 'check' },
  ]);
  assert.equal(replay.ignored.length, 1);
  assert.match(replay.ignored[0].error, /cannot check/i);
  assert.equal(replay.state.hand.toAct, 0);
  assert.equal(Engine.potTotal(replay.state.hand), 30);
});

test('side pots separate short all-ins from deeper stacks', () => {
  const result = Engine.buildPots([
    { seat: 0, total: 100, folded: false },
    { seat: 1, total: 300, folded: false },
    { seat: 2, total: 300, folded: false },
  ]);
  assert.deepEqual(result.refunds, []);
  assert.equal(result.pots.length, 2);
  assert.deepEqual(result.pots[0], { amount: 300, eligible: [0, 1, 2], auto: false, uncalled: false });
  assert.deepEqual(result.pots[1], { amount: 400, eligible: [1, 2], auto: false, uncalled: false });
});

test('odd chips are distributed deterministically and never lost', () => {
  const shares = Engine.splitPot(5, [0, 2], 0, 3);
  assert.equal(Object.values(shares).reduce((sum, value) => sum + value, 0), 5);
  assert.deepEqual(Object.keys(shares).map(Number).sort(), [0, 2]);
});

const card = (rank, suit) => '23456789TJQKA'.indexOf(rank) * 4 + 'shdc'.indexOf(suit);

test('turn equity is exact for the prototype all-in example', () => {
  const holes = [
    [card('Q', 'd'), card('Q', 's')],
    [card('J', 's'), card('8', 'd')],
  ];
  const board = [card('8', 's'), card('J', 'd'), card('2', 'c'), card('4', 'h')];
  const result = Odds.runout(holes, board);
  assert.equal(result.exact, true);
  assert.ok(Math.abs(result.eq[0] - 8 / 44) < 1e-12);
  assert.ok(Math.abs(result.eq[1] - 36 / 44) < 1e-12);
  assert.equal(result.outs[0].length, 8);
});

const Stats = require('../src/core/stats');

test('multiway all-ins pay main and side pots without creating or losing chips', () => {
  const config = {
    players: [
      { name: 'Short', chips: 100 },
      { name: 'Middle', chips: 200 },
      { name: 'Deep', chips: 300 },
    ],
    sb: 10,
    engineVersion: Engine.VERSION,
  };
  const events = [
    { type: 'init', config },
    { type: 'startHand', t: 1000 },
    { type: 'action', seat: 0, kind: 'allin', t: 2000 },
    { type: 'action', seat: 1, kind: 'allin', t: 3000 },
    { type: 'action', seat: 2, kind: 'call', t: 4000 },
    { type: 'pickWinners', picks: [{ pot: 0, winners: [0] }, { pot: 1, winners: [2] }], t: 5000 },
  ];
  const replay = Engine.replay(events);
  assert.deepEqual(replay.ignored, []);
  assert.equal(replay.state.hand, null);
  assert.deepEqual(replay.state.lastResult.pots.map((pot) => pot.amount), [300, 200]);
  assert.deepEqual(replay.state.players.map((player) => player.chips), [300, 0, 300]);
  assert.equal(Engine.chipsTotal(replay.state), 600);

  const stats = Stats.compute(config, replay.effective);
  assert.equal(stats.players[0].vpip, 100);
  assert.equal(stats.players[0].pfr, 100);
  assert.equal(stats.players[1].threeBetPct, 100);
  assert.equal(stats.players[0].allInHands, 1);
  assert.equal(stats.players[0].allInWins, 1);
});

test('card commitments verify the intended card and reject altered cards or salts', () => {
  const salt = '0123456789abcdef0123456789abcdef';
  const queenOfHearts = card('Q', 'h');
  const fingerprint = Engine.cardFp(queenOfHearts, salt);
  assert.equal(Engine.cardOk(fingerprint, queenOfHearts, salt), true);
  assert.equal(Engine.cardOk(fingerprint, card('Q', 'd'), salt), false);
  assert.equal(Engine.cardOk(fingerprint, queenOfHearts, salt + 'x'), false);
});

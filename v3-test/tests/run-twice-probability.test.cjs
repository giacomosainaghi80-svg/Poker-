const assert = require('node:assert/strict');
const { test } = require('node:test');
const O = require('../src/core/odds');

test('runout probabilities exclude dead cards from the other Run-it-twice board', () => {
  const holes = [[0, 5], [10, 15]];
  const board = [20, 25, 30, 35];
  const dead = [40, 41, 42];
  const result = O.runout(holes, board, dead);
  assert.equal(result.exact, true);
  assert.ok(Math.abs(result.eq.reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
  result.outs.flat().forEach(card => assert.equal(dead.includes(card), false));
});

test('a completed board still reports exact equity when the other board is dead', () => {
  const result = O.runout([[0, 5], [10, 15]], [20, 25, 30, 35, 40], [41, 42, 43]);
  assert.equal(result.exact, true);
  assert.ok(result.eq.every(value => value === 0 || value === 0.5 || value === 1));
  assert.ok(Math.abs(result.eq.reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
});

const assert = require('node:assert/strict');
const { test } = require('node:test');
const E = require('../src/core/engine');

const base = chaos => E.replay([
  { type:'init', config:{ multi:true, host:'H', startChips:1000, sb:10, dealt:true, engineVersion:E.VERSION, chaos, chaosTheme:'xmas' } },
  { type:'claim', by:'A', seat:0, name:'Ann', t:1 },
  { type:'claim', by:'B', seat:1, name:'Ben', t:2 },
]).state;

test('All-in Show stores intensity and Christmas theme separately', () => {
  const state = base(2);
  assert.equal(state.chaos, 2);
  assert.equal(state.chaosTheme, 'xmas');
  const view = E.describe(state);
  assert.equal(view.chaos, 2);
  assert.equal(view.chaosTheme, 'xmas');
});

test('legacy Christmas mode migrates to Mild plus Christmas theme', () => {
  const state = E.replay([{ type:'init', config:{ multi:true, host:'H', startChips:1000, sb:10, dealt:true, engineVersion:9, chaos:4 } }]).state;
  assert.equal(state.chaos, 1);
  assert.equal(state.chaosTheme, 'xmas');
});

test('host settings accept only four intensities and known themes', () => {
  let state = base(1);
  let result = E.apply(state, { type:'settings', by:'H', t:3, json:'{"chaos":3,"chaosTheme":null}' });
  assert.equal(result.error, undefined);
  assert.equal(result.state.chaos, 3);
  assert.equal(result.state.chaosTheme, null);
  result = E.apply(result.state, { type:'settings', by:'H', t:4, json:'{"chaos":4}' });
  assert.equal(result.error, undefined);
  assert.equal(result.state.chaos, 1);
  assert.equal(result.state.chaosTheme, 'xmas');
  assert.match(E.apply(result.state, { type:'settings', by:'H', t:5, json:'{"chaos":5}' }).error, /0 to 3/);
  assert.match(E.apply(result.state, { type:'settings', by:'H', t:5, json:'{"chaosTheme":"halloween"}' }).error, /unknown/);
});

test('scenic style is stored at creation and immutable for the table', () => {
  const init = { multi:true, host:'H', startChips:1000, sb:10, dealt:true, engineVersion:E.VERSION, chaos:2, sceneStyle:'wonderland' };
  const state = E.replay([{ type:'init', config:init }]).state;
  assert.equal(state.sceneStyle, 'wonderland');
  assert.equal(E.describe(state).sceneStyle, 'wonderland');
  assert.equal(E.describe(state).v14, true);
  const legacy = E.replay([{ type:'init', config:{ ...init, engineVersion:13 } }]).state;
  assert.equal(legacy.sceneStyle, null);
  assert.match(E.apply(state, { type:'settings', by:'H', t:2, json:'{"sceneStyle":"comic"}' }).error, /fixed for this table/);
  assert.throws(() => E.createGame({ ...init, sceneStyle:'television-copy' }), /unknown All-in Show style/);
  assert.deepEqual(E.SCENIC_STYLES, ['casino','comic','underground','wonderland','arcana','clockwork','grimoire','dystopia','skybound','neonlab']);
});

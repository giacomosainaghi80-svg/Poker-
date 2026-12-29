const assert=require('node:assert/strict');
const {test}=require('node:test');
const E=require('../src/core/engine');
const S=require('../src/core/stats');

test('statistics retain action totals by street and position results',()=>{
 const config={players:[{name:'A',chips:1000},{name:'B',chips:1000},{name:'C',chips:1000}],sb:10,engineVersion:E.VERSION};
 const events=[
  {type:'init',config},{type:'startHand',t:1},
  {type:'action',seat:0,kind:'call',t:2},{type:'action',seat:1,kind:'call',t:3},{type:'action',seat:2,kind:'check',t:4},
  {type:'action',seat:1,kind:'check',t:5},{type:'action',seat:2,kind:'bet',amount:20,t:6},{type:'action',seat:0,kind:'call',t:7},{type:'action',seat:1,kind:'fold',t:8},
  {type:'action',seat:2,kind:'check',t:9},{type:'action',seat:0,kind:'check',t:10},
  {type:'action',seat:2,kind:'check',t:11},{type:'action',seat:0,kind:'check',t:12},
  {type:'pickWinners',picks:[{pot:0,winners:[0]}],t:13},
 ];
 const replay=E.replay(events); assert.deepEqual(replay.ignored,[]);
 const stats=S.compute(replay.init,replay.effective), a=stats.players[0], c=stats.players[2];
 assert.deepEqual(a.byStreet.preflop,{bets:0,raises:0,calls:1,checks:0,folds:0});
 assert.deepEqual(a.byStreet.flop,{bets:0,raises:0,calls:1,checks:0,folds:0});
 assert.equal(a.byStreet.turn.checks,1); assert.equal(a.byStreet.river.checks,1);
 assert.equal(c.byStreet.preflop.checks,1); assert.equal(c.byStreet.flop.bets,1);
 assert.equal(a.byPosition.BTN.hands,1); assert.equal(c.byPosition.BB.hands,1);
});

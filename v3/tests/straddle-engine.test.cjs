const assert=require('node:assert/strict');
const {test}=require('node:test');
const E=require('../src/core/engine');
const S=require('../src/core/stats');

function table(n=4,chips=100){
 const config={multi:true,host:'H',startChips:chips,sb:5,engineVersion:13,straddleAllowed:true};
 const events=[{type:'init',config}];
 for(let i=0;i<n;i++) events.push({type:'claim',by:String.fromCharCode(65+i),seat:i,name:'P'+i,t:i+1});
 return {config,events,state:E.replay(events).state};
}

test('four-handed UTG may choose 2 BB and acts last before the flop',()=>{
 const x=table(4), events=x.events.concat([
  {type:'straddleNext',by:'D',seat:3,amount:2,t:10},
  {type:'startHand',by:'H',t:11},
 ]);
 let r=E.replay(events); assert.deepEqual(r.ignored,[]);
 const h=r.state.hand;
 assert.equal(h.button,0); assert.equal(h.sbSeat,1); assert.equal(h.bbSeat,2); assert.equal(h.straddleSeat,3); assert.equal(h.straddleAmount,20);
 assert.equal(h.toAct,0); assert.equal(h.currentBet,20); assert.equal(h.lastRaise,20);
 assert.equal(h.seats[1].total,5); assert.equal(h.seats[2].total,10); assert.equal(h.seats[3].total,20);
 assert.equal(E.legalActions(r.state,0).minTo,40);
 r=E.replay(events.concat([
  {type:'action',by:'A',seat:0,kind:'call',t:12},{type:'action',by:'B',seat:1,kind:'call',t:13},{type:'action',by:'C',seat:2,kind:'call',t:14},
 ]));
 assert.equal(r.state.hand.toAct,3);
 assert.equal(E.chipsTotal(r.state),400);
});

test('eligible player chooses 3 or 4 BB, may cancel, and host may act for them',()=>{
 const x=table(4);
 let r=E.replay(x.events.concat({type:'straddleNext',by:'H',seat:3,amount:3,t:10}));
 assert.deepEqual(r.ignored,[]); assert.deepEqual(r.state.nextStraddle,{seat:3,multiplier:3});
 r=E.apply(r.state,{type:'straddleNext',by:'D',seat:3,amount:0,t:11}); assert.equal(r.state.nextStraddle,null);
 r=E.apply(r.state,{type:'straddleNext',by:'D',seat:3,amount:4,t:12}); assert.deepEqual(r.state.nextStraddle,{seat:3,multiplier:4});
});

test('wrong seat, heads-up, unsupported amount, and insufficient stack are rejected',()=>{
 let x=table(4), r=E.apply(x.state,{type:'straddleNext',by:'A',seat:0,amount:2,t:10}); assert.match(r.error,/only the next UTG/);
 r=E.apply(x.state,{type:'straddleNext',by:'D',seat:3,amount:5,t:10}); assert.match(r.error,/2, 3, or 4/);
 x=table(2); r=E.apply(x.state,{type:'straddleNext',by:'A',seat:0,amount:2,t:10}); assert.match(r.error,/heads-up/);
 x=table(4,15); r=E.apply(x.state,{type:'straddleNext',by:'D',seat:3,amount:2,t:10}); assert.match(r.error,/not enough chips/);
});

test('straddle selection is consumed by one hand and existing tables remain disabled',()=>{
 const x=table(3), events=x.events.concat([{type:'straddleNext',by:'A',seat:0,amount:2,t:10},{type:'startHand',by:'H',t:11}]);
 let r=E.replay(events); assert.equal(r.state.nextStraddle,null); assert.equal(r.state.hand.straddleSeat,0);
 const old=E.replay([{type:'init',config:{multi:true,host:'H',startChips:100,sb:5,engineVersion:12}},{type:'claim',by:'A',seat:0,name:'A',t:1},{type:'claim',by:'B',seat:1,name:'B',t:2},{type:'claim',by:'C',seat:2,name:'C',t:3},{type:'straddleNext',by:'A',seat:0,amount:2,t:4}]);
 assert.equal(old.ignored.length,1); assert.match(old.ignored[0].error,/not allowed/);
});

test('forced straddle is recorded but does not count as VPIP or PFR',()=>{
 const x=table(4), events=x.events.concat([
  {type:'straddleNext',by:'D',seat:3,amount:2,t:10},{type:'startHand',by:'H',t:11},
  {type:'action',by:'A',seat:0,kind:'fold',t:12},{type:'action',by:'B',seat:1,kind:'fold',t:13},{type:'action',by:'C',seat:2,kind:'fold',t:14},
 ]);
 const r=E.replay(events); assert.deepEqual(r.ignored,[]); assert.equal(r.state.hand,null);
 const stats=S.compute(r.init,r.effective), straddler=stats.players[3];
 assert.equal(straddler.vpip,0); assert.equal(straddler.pfr,0);
 assert.equal(stats.hands[0].straddleSeat,3); assert.equal(stats.hands[0].straddleAmount,20);
});

for(let n=3;n<=9;n++) test(`${n}-handed straddle uses predicted UTG and starts action to its left`,()=>{
 const x=table(n), utg=n===3?0:3, uid=String.fromCharCode(65+utg);
 const r=E.replay(x.events.concat([{type:'straddleNext',by:uid,seat:utg,amount:2,t:20},{type:'startHand',by:'H',t:21}]));
 assert.deepEqual(r.ignored,[]);
 assert.equal(r.state.hand.straddleSeat,utg);
 assert.equal(r.state.hand.toAct,(utg+1)%n);
 assert.equal(E.chipsTotal(r.state),n*100);
});


test('raise presets after a 3 BB straddle include the call before applying pot fractions',()=>{
 const config={multi:true,host:'H',startChips:3000,sb:10,engineVersion:13,straddleAllowed:true};
 const events=[{type:'init',config}];
 for(let i=0;i<4;i++) events.push({type:'claim',by:String.fromCharCode(65+i),seat:i,name:'P'+i,t:i+1});
 events.push(
  {type:'straddleNext',by:'D',seat:3,amount:3,t:10},
  {type:'startHand',by:'H',t:11},
  {type:'action',by:'A',seat:0,kind:'call',t:12},
  {type:'action',by:'B',seat:1,kind:'raise',amount:260,t:13},
 );
 const r=E.replay(events); assert.deepEqual(r.ignored,[]);
 const L=E.legalActions(r.state,2);
 assert.equal(L.pot,400); assert.equal(L.toCall,240);
 assert.deepEqual(L.presets,{min:460,half:580,threeQuarter:740,pot:900,twoPot:1540,allIn:3000});
});


test('pending straddle clears when its owner leaves and a new player takes the seat',()=>{
 const x=table(4), events=x.events.concat([
  {type:'straddleNext',by:'D',seat:3,amount:2,t:10},
  {type:'leave',by:'D',seat:3,t:11},
  {type:'claim',by:'X',seat:3,name:'New player',t:12},
  {type:'startHand',by:'H',t:13},
 ]);
 const r=E.replay(events); assert.deepEqual(r.ignored,[]);
 assert.equal(r.state.hand.straddleSeat,null);
 assert.equal(r.state.hand.seats[3].total,0);
});

test('pending straddle clears when the host reassigns that seat',()=>{
 const x=table(4), events=x.events.concat([
  {type:'straddleNext',by:'D',seat:3,amount:2,t:10},
  {type:'claim',by:'X',seat:3,name:'P3',t:11},
  {type:'reassign',by:'H',seat:3,uid:'X',t:12},
 ]);
 const r=E.replay(events); assert.deepEqual(r.ignored,[]);
 assert.equal(r.state.nextStraddle,null);
 assert.equal(r.state.players[3].uid,'X');
});

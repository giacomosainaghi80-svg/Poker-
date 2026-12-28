const assert=require('node:assert/strict');
const {test}=require('node:test');
const E=require('../src/core/engine');
const D=require('../src/core/dealer');

function preflopFixture(){
 const config={multi:true,host:'H',startChips:100,sb:5,dealt:true,engineVersion:12,runTwiceAllowed:true};
 const setup=[{type:'init',config},{type:'claim',by:'A',seat:0,name:'Ann',t:1},{type:'claim',by:'B',seat:1,name:'Ben',t:2}];
 const p=D.prepare(E.replay(setup).state);
 const events=setup.concat([
  {type:'startHand',by:'H',t:3,json:p.json},
  {type:'action',by:'A',seat:0,kind:'allin',t:4},{type:'action',by:'B',seat:1,kind:'call',t:5},
  {type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:6},{type:'runTwiceVote',by:'B',seat:1,kind:'yes',t:7},
  {type:'show',by:'A',seat:0,t:8,json:D.showJson(p.deck,0)},{type:'show',by:'B',seat:1,t:9,json:D.showJson(p.deck,1)},
 ]);
 return {events,p};
}

const boardEvents=(p,run,t)=>[
 {type:'board',by:'H',t:t++,json:D.boardJson(p.deck,0,run)},
 {type:'board',by:'H',t:t++,json:D.boardJson(p.deck,3,run)},
 {type:'board',by:'H',t:t++,json:D.boardJson(p.deck,4,run)},
];

test('normal dealer completes board one then board two and reaches payout-ready state',()=>{
 const {events,p}=preflopFixture();
 const all=events.concat(boardEvents(p,0,10),boardEvents(p,1,13));
 const r=E.replay(all);
 assert.deepEqual(r.ignored,[]);
 assert.equal(r.state.hand.phase,'runTwiceReady');
 assert.deepEqual(r.state.hand.boards,[p.deck.board,p.deck.run2]);
 assert.equal(r.state.hand.dealRun,1);
 const unique=new Set([].concat(...r.state.hand.boards,...Object.values(r.state.hand.cards)));
 assert.equal(unique.size,14);
});

test('dealer cannot deal board two before board one is complete',()=>{
 const {events,p}=preflopFixture();
 const wrong={type:'board',by:'H',t:10,json:D.boardJson(p.deck,0,1)};
 const r=E.replay(events.concat(wrong));
 assert.equal(r.ignored.length,1);
 assert.match(r.ignored[0].error,/wrong runout/);
 assert.equal(r.state.hand.dealRun,0);
 assert.deepEqual(r.state.hand.boards,[[],[]]);
});

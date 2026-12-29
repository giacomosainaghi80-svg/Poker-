const assert=require('node:assert/strict');
const {test}=require('node:test');
const E=require('../src/core/engine');
const D=require('../src/core/dealer');

function state(version){
 return E.replay([
  {type:'init',config:{multi:true,host:'H',startChips:1000,sb:10,dealt:true,engineVersion:version}},
  {type:'claim',by:'A',seat:0,name:'Ann',t:1},
  {type:'claim',by:'B',seat:1,name:'Ben',t:2},
 ]).state;
}

test('engine-v12 dealer commits two disjoint five-card runouts',()=>{
 const s=state(12), p=D.prepare(s), o=JSON.parse(p.json);
 assert.equal(o.b.length,5); assert.equal(o.r.length,5);
 assert.equal(new Set([...o.b,...o.r]).size,10);
 assert.equal(p.deck.board.length,5); assert.equal(p.deck.run2.length,5);
 assert.equal(new Set([...p.deck.board,...p.deck.run2,...p.deck.hole[0],...p.deck.hole[1]]).size,14);
 const a=JSON.parse(D.boardJson(p.deck,3,1));
 assert.equal(a.run,1); assert.deepEqual(a.c,p.deck.run2.slice(3,4));
});

test('legacy dealer emits one board and v12 rejects a missing or duplicate second runout',()=>{
 const old=state(11), p=D.prepare(old), o=JSON.parse(p.json);
 assert.equal(o.r,undefined);
 let modern=state(12);
 let r=E.apply(modern,{type:'startHand',by:'H',t:3,json:JSON.stringify(o)});
 assert.match(r.error,/commit the second runout/);
 const good=D.prepare(modern), bad=JSON.parse(good.json); bad.r[4]=bad.b[0];
 r=E.apply(modern,{type:'startHand',by:'H',t:3,json:JSON.stringify(bad)});
 assert.match(r.error,/same fingerprint/);
});

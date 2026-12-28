const assert=require('node:assert/strict');
const {test}=require('node:test');
const E=require('../src/core/engine');

const total=shares=>Object.values(shares).reduce((a,b)=>a+b,0);

test('odd pot chip goes to board one',()=>{
 const r=E.splitPotTwice(101,[[0],[1]],2,3);
 assert.deepEqual(r.boards.map(b=>b.amount),[51,50]);
 assert.deepEqual(r.shares,{0:51,1:50});
 assert.equal(total(r.shares),101);
});

test('one player can scoop both boards',()=>{
 const r=E.splitPotTwice(200,[[1],[1]],0,3);
 assert.deepEqual(r.shares,{1:200});
 assert.equal(total(r.shares),200);
});

test('different chops can quarter a pot',()=>{
 const r=E.splitPotTwice(100,[[0,1],[1,2]],2,3);
 assert.deepEqual(r.shares,{0:25,1:50,2:25});
 assert.equal(total(r.shares),100);
});

test('odd winner chips follow the existing left-of-button order within each board',()=>{
 const r=E.splitPotTwice(103,[[0,1],[0,1]],0,3);
 assert.deepEqual(r.boards.map(b=>b.amount),[52,51]);
 assert.deepEqual(r.boards[0].shares,{1:26,0:26});
 assert.deepEqual(r.boards[1].shares,{1:26,0:25});
 assert.equal(total(r.shares),103);
});

test('main and side pots split independently without losing chips',()=>{
 const main=E.splitPotTwice(301,[[0],[1,2]],0,3);
 const side=E.splitPotTwice(199,[[1],[2]],0,3);
 const combined={};
 for(const result of [main,side]) for(const [seat,amount] of Object.entries(result.shares)) combined[seat]=(combined[seat]||0)+amount;
 assert.equal(total(combined),500);
 assert.deepEqual(main.boards.map(b=>b.amount),[151,150]);
 assert.deepEqual(side.boards.map(b=>b.amount),[100,99]);
});

const D=require('../src/core/dealer');

test('app-dealt multiway main and side pots settle independently on both boards',()=>{
 const config={multi:true,host:'H',startChips:300,sb:5,dealt:true,engineVersion:12,runTwiceAllowed:true};
 const setup=[
  {type:'init',config},
  {type:'claim',by:'A',seat:0,name:'Short',t:1},{type:'claim',by:'B',seat:1,name:'Middle',t:2},{type:'claim',by:'C',seat:2,name:'Deep',t:3},
  {type:'adjust',by:'H',seat:0,delta:-200,t:4},{type:'adjust',by:'H',seat:1,delta:-100,t:5},
 ];
 const prepared=D.prepare(E.replay(setup).state);
 const events=setup.concat([
  {type:'startHand',by:'H',t:6,json:prepared.json},
  {type:'action',by:'A',seat:0,kind:'allin',t:7},{type:'action',by:'B',seat:1,kind:'allin',t:8},{type:'action',by:'C',seat:2,kind:'call',t:9},
  {type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:10},{type:'runTwiceVote',by:'B',seat:1,kind:'yes',t:11},{type:'runTwiceVote',by:'C',seat:2,kind:'yes',t:12},
  ...[0,1,2].map((seat,i)=>({type:'show',by:['A','B','C'][i],seat,t:13+i,json:D.showJson(prepared.deck,seat)})),
  ...[0,3,4].map((have,i)=>({type:'board',by:'H',t:16+i,json:D.boardJson(prepared.deck,have,0)})),
  ...[0,3,4].map((have,i)=>({type:'board',by:'H',t:19+i,json:D.boardJson(prepared.deck,have,1)})),
 ]);
 const r=E.replay(events);
 assert.deepEqual(r.ignored,[]);
 assert.equal(r.state.hand,null);
 assert.deepEqual(r.state.lastResult.pots.map(p=>p.amount),[300,200]);
 assert.deepEqual(r.state.lastResult.pots[0].boards.map(b=>b.amount),[150,150]);
 assert.deepEqual(r.state.lastResult.pots[1].boards.map(b=>b.amount),[100,100]);
 assert.equal(r.state.players.reduce((sum,p)=>sum+p.chips,0),600);
 assert.equal(E.chipsTotal(r.state),600);
});

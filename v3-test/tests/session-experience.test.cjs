const assert=require('node:assert/strict');
const {test}=require('node:test');
const E=require('../src/core/engine');

const config={players:[{name:'A',chips:100},{name:'B',chips:100}],sb:5,levelMinutes:10,engineVersion:E.VERSION};
function betweenHands(){return E.replay([{type:'init',config},{type:'startHand',t:10},{type:'action',seat:0,kind:'fold',t:20}]);}

test('session pause blocks new hands and preserves stacks and results',()=>{
 const base=betweenHands(); assert.equal(base.state.hand,null); const chips=base.state.players.map(p=>p.chips),result=base.state.lastResult;
 let paused=E.apply(base.state,{type:'settings',t:100,json:'{"sessionPaused":true}'}); assert.equal(paused.error,undefined); assert.equal(paused.state.sessionPaused,true); assert.equal(paused.state.timer.pausedAt,100);
 const blocked=E.apply(paused.state,{type:'startHand',t:110}); assert.match(blocked.error,/session is paused/);
 assert.deepEqual(paused.state.players.map(p=>p.chips),chips); assert.deepEqual(paused.state.lastResult,result);
 let resumed=E.apply(paused.state,{type:'settings',t:200,json:'{"sessionPaused":false}'}); assert.equal(resumed.state.sessionPaused,false); assert.equal(resumed.state.timer.pausedAt,null); assert.equal(resumed.state.timer.pausedMs,100);
 const started=E.apply(resumed.state,{type:'startHand',t:210}); assert.equal(started.error,undefined); assert.ok(started.state.hand);
});

test('pause before first hand does not create blind-timer offset',()=>{
 let state=E.createGame(config); state=E.apply(state,{type:'settings',t:10,json:'{"sessionPaused":true}'}).state; assert.equal(state.timer.pausedAt,null); state=E.apply(state,{type:'settings',t:20,json:'{"sessionPaused":false}'}).state; assert.equal(state.timer.pausedMs,0);
});

test('session resume does not override a manually paused blind timer',()=>{
 let state=betweenHands().state; state=E.apply(state,{type:'pause',t:50}).state; assert.equal(state.timer.pausedAt,50);
 state=E.apply(state,{type:'settings',t:100,json:'{"sessionPaused":true}'}).state; assert.equal(state.sessionPausedTimer,false);
 state=E.apply(state,{type:'settings',t:200,json:'{"sessionPaused":false}'}).state; assert.equal(state.timer.pausedAt,50);
 const bad=E.apply(state,{type:'resume',t:210}); assert.equal(bad.error,undefined);
});

test('session pause can only change between hands',()=>{
 let state=E.replay([{type:'init',config},{type:'startHand',t:10}]).state;
 const r=E.apply(state,{type:'settings',t:20,json:'{"sessionPaused":true}'}); assert.match(r.error,/between hands/);
});

const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('settlement payment marks are local, resettable, and game-scoped',()=>{
 const source=fs.readFileSync(path.join(__dirname,'..','cash.html'),'utf8'),start=source.indexOf("const PAYMENTS_KEY"),end=source.indexOf('function privateHistory',start); assert.ok(start>0&&end>start);
 const store=new Map(),localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v)}; let game='g1';
 const context={localStorage,gameId:()=>game,render:()=>{},result:null};vm.createContext(context);vm.runInContext(source.slice(start,end)+'\nresult={paymentMarks,paymentId,setPaymentMark,clearPaymentMarks};',context);
 const id=context.result.paymentId({from:'A',to:'B',amount:10},false); context.result.setPaymentMark(id,true);assert.equal(context.result.paymentMarks().has(id),true);
 context.result.setPaymentMark(id,false);assert.equal(context.result.paymentMarks().has(id),false);
 context.result.setPaymentMark(id,true);game='g2';assert.equal(context.result.paymentMarks().has(id),false);game='g1';context.result.clearPaymentMarks();assert.equal(context.result.paymentMarks().size,0);
 assert.doesNotMatch(source.slice(start,end),/firebase|conn\.|backend/i);
});

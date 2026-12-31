'use strict';
const assert=require('node:assert/strict');const{test}=require('node:test');const E=require('../src/core/engine');const Sync=require('../src/core/sync');const{FakeServer}=require('../src/core/fake-server');
const wait=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn,label,timeout=5000){const start=Date.now();while(Date.now()-start<timeout){const v=fn();if(v)return v;await wait(10)}throw Error('timeout '+label)}
const plain=value=>JSON.parse(JSON.stringify(value));
async function make(){const server=new FakeServer(),hostBe=server.connect('H',{latency:4});const made=await Sync.createTable(hostBe,{sb:5,startChips:200,engineVersion:E.VERSION});const host=Sync.connect(hostBe,made.gid);await host.ready();const obsBe=server.connect('O',{latency:5});await Sync.joinTable(obsBe,made.gid,made.code);const observer=Sync.connect(obsBe,made.gid);await observer.ready();await host.send('claim',{seat:0,name:'Hal'}).promise;await observer.send('claim',{seat:1,name:'Ona'}).promise;await until(()=>host.snapshot().state.players.filter(p=>p.status==='active').length===2,'claims');return{host,observer};}
function equivalent(connection){const snap=connection.snapshot(),full=E.replay(snap.list);assert.deepEqual(plain(snap.state),plain(full.state));assert.deepEqual(snap.effective.map(e=>e.type),full.effective.map(e=>e.type));assert.deepEqual(snap.ignored.map(e=>e.error),full.ignored.map(e=>e.error));}

test('append-only remote events use incremental apply and stay identical to full replay',async()=>{const{host,observer}=await make();const start=observer.replayMetrics();for(let hand=0;hand<12;hand++){const started=host.send('startHand',{});assert.equal(started.error,undefined,'start '+hand+': '+started.error);await started.promise;await until(()=>observer.snapshot().state.hand,'start '+hand);const d=E.describe(host.snapshot().state),seat=d.toAct;const owner=seat===0?host:observer;const L=E.legalActions(owner.snapshot().state,seat),acted=owner.send('action',{seat,kind:L.canFold?'fold':L.canCheck?'check':'call'});assert.equal(acted.error,undefined,'action '+hand+': '+acted.error);await acted.promise;await until(()=>!observer.snapshot().state.hand&&!host.snapshot().state.hand,'end '+hand);equivalent(observer);}const metrics=observer.replayMetrics();assert.ok(metrics.incrementalApplies-start.incrementalApplies>=20,JSON.stringify(metrics));assert.ok(metrics.fullReplays-start.fullReplays<=8,JSON.stringify(metrics));host.close();observer.close();});

test('undo falls back to full replay and remains equivalent',async()=>{const{host,observer}=await make();const before=observer.replayMetrics();await host.send('adjust',{seat:0,delta:25}).promise;await until(()=>observer.snapshot().state.players[0].chips===225,'adjust');equivalent(observer);await host.send('undo',{}).promise;await until(()=>observer.snapshot().state.players[0].chips===200,'undo');equivalent(observer);const after=observer.replayMetrics();assert.ok(after.fullReplays>before.fullReplays,JSON.stringify({before,after}));host.close();observer.close();});

test('a long append-only log stays incremental on a watching phone',async()=>{
 let handlers=null,now=1;const backend={uid:()=> 'W',now:()=>now,subscribe:(gid,h)=>{handlers=h;return()=>{}},readRoom:async()=>null};
 const connection=Sync.connect(backend,'abcdefghijklmnopqrst');
 handlers.onMeta({host:'H',creator:'H',code:'ABCDEF',hostSeen:1});
 handlers.onEvent('init',{by:'H',t:1,type:'init',json:JSON.stringify({multi:true,host:'H',startChips:100,sb:5,engineVersion:E.VERSION})});
 await connection.ready();connection.snapshot();const before=connection.replayMetrics();
 for(let i=0;i<2000;i++){now=i+2;handlers.onEvent('k'+String(i).padStart(5,'0'),{by:'H',t:now,type:'settings',json:'{}'});}
 equivalent(connection);const after=connection.replayMetrics();
 assert.ok(after.incrementalApplies-before.incrementalApplies>=2000,JSON.stringify(after));
 assert.ok(after.fullReplays-before.fullReplays<=1,JSON.stringify(after));
 connection.close();
});

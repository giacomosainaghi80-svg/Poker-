const assert=require('node:assert/strict');
const {test}=require('node:test');
const Sync=require('../src/core/sync');
const {FakeServer}=require('../src/core/fake-server');

const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,timeout=3000){const start=Date.now();while(Date.now()-start<timeout){const v=fn();if(v)return v;await wait(10);}throw new Error('timed out: '+label);}

async function table(){
 const server=new FakeServer(), hostBe=server.connect('H',{latency:5});
 const made=await Sync.createTable(hostBe,{sb:5,startChips:100,engineVersion:13,straddleAllowed:true});
 const host=Sync.connect(hostBe,made.gid);await host.ready();
 const clients={H:{be:hostBe,c:host}};
 for(const [uid,seat,name] of [['A',0,'Ann'],['B',1,'Ben']]){
  const be=server.connect(uid,{latency:5});await Sync.joinTable(be,made.gid,made.code);const c=Sync.connect(be,made.gid);await c.ready();const sent=c.send('claim',{seat,name});await sent.promise;clients[uid]={be,c};
 }
 await until(()=>host.snapshot().state.players.filter(p=>p.status==='active').length===2,'players');
 return {server,made,clients};
}

test('offline owner action is optimistic locally, queued, then confirmed on every phone',async()=>{
 const {clients}=await table(),host=clients.H.c,a=clients.A;
 await host.send('startHand',{}).promise;await until(()=>a.c.snapshot().state.hand,'hand on A');
 a.be.goOffline();const sent=a.c.send('action',{seat:0,kind:'fold'});
 assert.equal(a.c.snapshot().state.hand,null,'local echo applies immediately');
 assert.ok(host.snapshot().state.hand,'other phones remain unchanged offline');
 a.be.goOnline();await sent.promise;await until(()=>host.snapshot().state.hand===null,'host confirmation');
 assert.equal(host.snapshot().state.lastResult.winner,1);
 Object.values(clients).forEach(x=>x.c.close());
});

test('rejected unclaimed write rolls back its local echo',async()=>{
 const {server,made,clients}=await table(),xBe=server.connect('X',{latency:10}),x=Sync.connect(xBe,made.gid);await x.ready();
 const sent=x.send('claim',{seat:2,name:'Intruder'});assert.equal(x.snapshot().state.players[2].name,'Intruder');
 await assert.rejects(sent.promise,/PERMISSION_DENIED/);await until(()=>x.snapshot().state.players[2].status==='empty','rollback');
 x.close();Object.values(clients).forEach(v=>v.c.close());
});

test('new connection with the same identity reconstructs seat and full event state',async()=>{
 const {clients,made}=await table(),a=clients.A;a.c.close();const again=Sync.connect(a.be,made.gid);await again.ready();
 assert.equal(again.mySeat(),0);assert.equal(again.snapshot().state.players[0].name,'Ann');assert.equal(again.snapshot().ignored.length,0);
 again.close();clients.B.c.close();clients.H.c.close();
});

test('concurrent host and owner actions converge to one effective decision',async()=>{
 const {clients}=await table(),host=clients.H.c,a=clients.A.c,b=clients.B.c;
 await host.send('startHand',{}).promise;await until(()=>a.snapshot().state.hand&&a.snapshot().state.hand.toAct===0,'A turn');
 const one=a.send('action',{seat:0,kind:'fold'}),two=host.send('action',{seat:0,kind:'fold'});await Promise.all([one.promise,two.promise]);
 await until(()=>!host.snapshot().state.hand&&!a.snapshot().state.hand&&!b.snapshot().state.hand,'settled everywhere');
 const states=[host,a,b].map(c=>c.snapshot());states.forEach(s=>{assert.equal(s.state.lastResult.winner,1);assert.equal(s.ignored.length,1);});
 assert.deepEqual(states.map(s=>s.state.players.map(p=>p.chips)),[states[0].state.players.map(p=>p.chips),states[0].state.players.map(p=>p.chips),states[0].state.players.map(p=>p.chips)]);
 Object.values(clients).forEach(v=>v.c.close());
});

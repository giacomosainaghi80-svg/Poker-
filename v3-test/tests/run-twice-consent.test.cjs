const assert = require('node:assert/strict');
const { test } = require('node:test');
const E = require('../src/core/engine');

const fp = n => n.toString(16).padStart(24, '0');
const config = version => ({ multi:true, host:'H', startChips:100, sb:5, dealt:true, engineVersion:version });
const start = version => [
  { type:'init', config:config(version) },
  { type:'claim', by:'A', seat:0, name:'Ann', t:1 },
  { type:'claim', by:'B', seat:1, name:'Ben', t:2 },
  { type:'startHand', by:'H', t:3, json:JSON.stringify({ h:{ 0:[fp(1),fp(2)], 1:[fp(3),fp(4)] }, b:[fp(5),fp(6),fp(7),fp(8),fp(9)], ...(version >= 12 ? { r:[fp(10),fp(11),fp(12),fp(13),fp(14)] } : {}) }) },
  { type:'action', by:'A', seat:0, kind:'allin', t:4 },
  { type:'action', by:'B', seat:1, kind:'call', t:5 },
];

test('new tables offer Run it twice by default; old tables remain run once', () => {
  const modern=E.replay(start(12));
  assert.deepEqual(modern.ignored, []);
  assert.equal(modern.state.hand.phase,'runTwiceOffer');
  assert.deepEqual(modern.state.hand.runTwice.eligible,[0,1]);
  const old=E.replay(start(11));
  assert.deepEqual(old.ignored, []);
  assert.equal(old.state.runTwiceAllowed,false);
  assert.equal(old.state.hand.phase,'reveal');
});

test('unanimous eligible votes resolve true and dealing resumes', () => {
  const r=E.replay(start(12).concat([
    { type:'runTwiceVote', by:'A', seat:0, kind:'yes', t:6 },
    { type:'runTwiceVote', by:'B', seat:1, kind:'yes', t:7 },
  ]));
  assert.deepEqual(r.ignored, []);
  assert.equal(r.state.hand.runTwice.resolved,true);
  assert.equal(r.state.hand.phase,'reveal');
});

test('one no resolves run once; duplicate, stale and ineligible votes are ignored', () => {
  let r=E.replay(start(12).concat([
    { type:'runTwiceVote', by:'A', seat:0, kind:'yes', t:6 },
    { type:'runTwiceVote', by:'A', seat:0, kind:'yes', t:7 },
    { type:'runTwiceVote', by:'H', seat:8, kind:'yes', t:8 },
    { type:'runTwiceVote', by:'B', seat:1, kind:'no', t:9 },
    { type:'runTwiceVote', by:'B', seat:1, kind:'yes', t:10 },
  ]));
  assert.equal(r.state.hand.runTwice.resolved,false);
  assert.equal(r.state.hand.phase,'reveal');
  assert.equal(r.ignored.length,3);
  assert.match(r.ignored[0].error,/already voted/);
  assert.match(r.ignored[1].error,/not your seat/);
  assert.match(r.ignored[2].error,/not awaiting/);
});

test('vote timeout rejects early calls and resolves a missing vote as run once', () => {
  const pending=E.replay(start(12).concat({type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:6}));
  const deadline=pending.state.hand.runTwice.deadline;
  let r=E.replay(start(12).concat([
    {type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:6},
    {type:'timeout',by:'A',seat:1,t:deadline-1},
  ]));
  assert.equal(r.ignored.length,1); assert.match(r.ignored[0].error,/time has not run out/);
  r=E.replay(start(12).concat([
    {type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:6},
    {type:'timeout',by:'A',seat:1,t:deadline},
  ]));
  assert.deepEqual(r.ignored,[]);
  assert.equal(r.state.hand.runTwice.votes[1],false);
  assert.equal(r.state.hand.runTwice.resolved,false);
  assert.equal(r.state.hand.phase,'reveal');
});

test('if nobody initiates during the offer window the hand runs once', () => {
  const offered=E.replay(start(12));
  const deadline=offered.state.hand.runTwice.deadline;
  const r=E.replay(start(12).concat({type:'timeout',by:'A',seat:0,t:deadline}));
  assert.deepEqual(r.ignored,[]);
  assert.equal(r.state.hand.runTwice.resolved,false);
  assert.equal(r.state.hand.phase,'reveal');
});

test('host can disable or re-enable future Run-it-twice offers', () => {
  const disabled=E.replay([
    {type:'init',config:{...config(12),runTwiceAllowed:false}},
    {type:'claim',by:'A',seat:0,name:'Ann',t:1},{type:'claim',by:'B',seat:1,name:'Ben',t:2},
  ]);
  assert.equal(disabled.state.runTwiceAllowed,false);
  let changed=E.apply(disabled.state,{type:'settings',by:'H',t:3,json:'{"runTwiceAllowed":true}'});
  assert.equal(changed.error,undefined); assert.equal(changed.state.runTwiceAllowed,true);
  changed=E.apply(changed.state,{type:'settings',by:'H',t:4,json:'{"runTwiceAllowed":false}'});
  assert.equal(changed.error,undefined); assert.equal(changed.state.runTwiceAllowed,false);
});


test('Run-it-twice permission is fixed when the hand starts', () => {
  const base = [
    {type:'init',config:{...config(12),runTwiceAllowed:false}},
    {type:'claim',by:'A',seat:0,name:'Ann',t:1},
    {type:'claim',by:'B',seat:1,name:'Ben',t:2},
    {type:'startHand',by:'H',t:3,json:JSON.stringify({h:{0:[fp(1),fp(2)],1:[fp(3),fp(4)]},b:[fp(5),fp(6),fp(7),fp(8),fp(9)]})},
    {type:'settings',by:'H',t:4,json:'{"runTwiceAllowed":true}'},
    {type:'action',by:'A',seat:0,kind:'allin',t:5},
    {type:'action',by:'B',seat:1,kind:'call',t:6},
  ];
  const enabledMidHand=E.replay(base);
  assert.deepEqual(enabledMidHand.ignored,[]);
  assert.equal(enabledMidHand.state.runTwiceAllowed,true);
  assert.equal(enabledMidHand.state.hand.runTwiceAllowed,false);
  assert.equal(enabledMidHand.state.hand.commit.r,undefined);
  assert.equal(enabledMidHand.state.hand.phase,'reveal');
  assert.equal(enabledMidHand.state.hand.boards,undefined);

  const committed=start(12).slice(0,4).concat([
    {type:'settings',by:'H',t:4,json:'{"runTwiceAllowed":false}'},
    {type:'action',by:'A',seat:0,kind:'allin',t:5},
    {type:'action',by:'B',seat:1,kind:'call',t:6},
  ]);
  const disabledMidHand=E.replay(committed);
  assert.deepEqual(disabledMidHand.ignored,[]);
  assert.equal(disabledMidHand.state.runTwiceAllowed,false);
  assert.equal(disabledMidHand.state.hand.runTwiceAllowed,true);
  assert.equal(disabledMidHand.state.hand.commit.r.length,5);
  assert.equal(disabledMidHand.state.hand.phase,'runTwiceOffer');
});

test('only a seat owner may vote; host fallback after the deadline can only choose run once', () => {
  const offered=E.replay(start(12));
  const deadline=offered.state.hand.runTwice.deadline;
  let r=E.replay(start(12).concat([
    {type:'setCoHost',by:'H',uid:'C',t:6},
    {type:'runTwiceVote',by:'H',seat:0,kind:'yes',t:7},
    {type:'runTwiceVote',by:'C',seat:1,kind:'yes',t:8},
  ]));
  assert.equal(r.ignored.length,2);
  assert.match(r.ignored[0].error,/not your seat/);
  assert.match(r.ignored[1].error,/not your seat/);
  assert.deepEqual(r.state.hand.runTwice.votes,{});
  assert.equal(r.state.hand.runTwice.resolved,null);

  r=E.replay(start(12).concat({type:'timeout',by:'H',seat:0,t:deadline}));
  assert.deepEqual(r.ignored,[]);
  assert.equal(r.state.hand.runTwice.votes[0],false);
  assert.equal(r.state.hand.runTwice.resolved,false);
  assert.equal(r.state.hand.phase,'reveal');
});


test('leaving with a pending Run-it-twice vote resolves Run once immediately', () => {
  const r=E.replay(start(12).concat([
    {type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:6},
    {type:'leave',by:'B',seat:1,t:7},
  ]));
  assert.deepEqual(r.ignored,[]);
  assert.equal(r.state.hand.runTwice.votes[1],false);
  assert.equal(r.state.hand.runTwice.resolved,false);
  assert.equal(r.state.hand.phase,'reveal');
});

test('host cannot undo a Run-it-twice vote or unanimous decision', () => {
  const events=start(12).concat([
    {type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:6},
    {type:'runTwiceVote',by:'B',seat:1,kind:'yes',t:7},
    {type:'undo',by:'H',t:8},
  ]);
  const r=E.replay(events);
  assert.equal(r.ignored.length,1);
  assert.match(r.ignored[0].error,/vote cannot be undone/);
  assert.equal(r.state.hand.runTwice.resolved,true);
  assert.equal(r.state.hand.phase,'reveal');
});

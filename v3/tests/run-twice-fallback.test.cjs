const assert=require('node:assert/strict');
const {test}=require('node:test');
const E=require('../src/core/engine');
const D=require('../src/core/dealer');

function fixture() {
  const config={multi:true,host:'H',startChips:100,sb:5,dealt:true,engineVersion:12,runTwiceAllowed:true};
  const setup=[
    {type:'init',config},
    {type:'claim',by:'A',seat:0,name:'Ann',t:1},
    {type:'claim',by:'B',seat:1,name:'Ben',t:2},
  ];
  const before=E.replay(setup).state, prepared=D.prepare(before);
  const events=setup.concat([
    {type:'startHand',by:'H',t:3,json:prepared.json},
    {type:'action',by:'A',seat:0,kind:'allin',t:4},
    {type:'action',by:'B',seat:1,kind:'call',t:5},
    {type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:6},
    {type:'runTwiceVote',by:'B',seat:1,kind:'yes',t:7},
    {type:'show',by:'A',seat:0,t:8,json:D.showJson(prepared.deck,0)},
    {type:'show',by:'B',seat:1,t:9,json:D.showJson(prepared.deck,1)},
  ]);
  return {events,prepared};
}

const allCards=state=>[].concat(...state.hand.boards,...Object.values(state.hand.cards));

test('fallback before board one deterministically completes both boards and locks the dealer',()=>{
  const {events,prepared}=fixture(), t=9+E.FRESH_MS;
  const fresh={type:'board',by:'A',t,json:'{"fresh":1}'};
  const first=E.replay(events.concat(fresh));
  assert.deepEqual(first.ignored,[]);
  assert.equal(first.state.hand.phase,'runTwiceReady');
  assert.deepEqual(first.state.hand.boards.map(b=>b.length),[5,5]);
  assert.equal(new Set(allCards(first.state)).size,14);
  assert.equal(first.state.hand.dealerLocked,true);
  assert.equal(first.state.hand.fallback.by,'A');
  assert.deepEqual(Object.keys(first.state.hand.fallback.runs),['0','1']);
  assert.deepEqual(first.state.hand.fallback.runs[0].from,0);
  assert.deepEqual(first.state.hand.fallback.runs[1].from,0);

  const replayed=E.replay(events.concat(fresh));
  assert.deepEqual(replayed.state.hand.boards,first.state.hand.boards);

  const dealerAttempt={type:'board',by:'H',t:t+1,json:D.boardJson(prepared.deck,0,0)};
  const withDealer=E.replay(events.concat(fresh,dealerAttempt));
  assert.equal(withDealer.ignored.length,1);
  assert.match(withDealer.ignored[0].error,/locked out/);
});

test('only the first concurrent fallback event changes state',()=>{
  const {events}=fixture(), t=9+E.FRESH_MS;
  const a={type:'board',by:'A',t,json:'{"fresh":1}'}, b={type:'board',by:'B',t:t+1,json:'{"fresh":1}'};
  const r=E.replay(events.concat(a,b));
  assert.equal(r.state.hand.phase,'runTwiceReady');
  assert.equal(r.state.hand.fallback.by,'A');
  assert.equal(r.ignored.length,1);
  assert.match(r.ignored[0].error,/cards are still needed|no cards are needed|dealer/i);
});

test('fallback between boards preserves verified board one and fills only board two',()=>{
  const {events,prepared}=fixture();
  const boardEvents=[
    {type:'board',by:'H',t:10,json:D.boardJson(prepared.deck,0,0)},
    {type:'board',by:'H',t:11,json:D.boardJson(prepared.deck,3,0)},
    {type:'board',by:'H',t:12,json:D.boardJson(prepared.deck,4,0)},
  ];
  const before=E.replay(events.concat(boardEvents));
  assert.deepEqual(before.ignored,[]);
  assert.equal(before.state.hand.phase,'deal');
  assert.equal(before.state.hand.dealRun,1);
  assert.deepEqual(before.state.hand.boards[0],prepared.deck.board);
  assert.equal(before.state.hand.boards[1].length,0);

  const fresh={type:'board',by:'A',t:12+E.FRESH_MS,json:'{"fresh":1}'};
  const after=E.replay(events.concat(boardEvents,fresh));
  assert.equal(after.state.hand.phase,'runTwiceReady');
  assert.deepEqual(after.state.hand.boards[0],prepared.deck.board);
  assert.equal(after.state.hand.fallback.runs[0],undefined);
  assert.equal(after.state.hand.fallback.runs[1].from,0);
  assert.equal(new Set(allCards(after.state)).size,14);
});

function sharedStreetFixture(street) {
  const config={multi:true,host:'H',startChips:100,sb:5,dealt:true,engineVersion:12,runTwiceAllowed:true};
  const setup=[{type:'init',config},{type:'claim',by:'A',seat:0,name:'Ann',t:1},{type:'claim',by:'B',seat:1,name:'Ben',t:2}];
  const prepared=D.prepare(E.replay(setup).state);
  const events=setup.concat([
    {type:'startHand',by:'H',t:3,json:prepared.json},
    {type:'action',by:'A',seat:0,kind:'call',t:4},
    {type:'action',by:'B',seat:1,kind:'check',t:5},
    {type:'board',by:'H',t:6,json:D.boardJson(prepared.deck,0,0)},
  ]);
  let t=7;
  if (street === 'turn') events.push(
    {type:'action',by:'B',seat:1,kind:'check',t:t++},
    {type:'action',by:'A',seat:0,kind:'check',t:t++},
    {type:'board',by:'H',t:t++,json:D.boardJson(prepared.deck,3,0)},
  );
  events.push(
    {type:'action',by:'B',seat:1,kind:'allin',t:t++},
    {type:'action',by:'A',seat:0,kind:'call',t:t++},
    {type:'runTwiceVote',by:'A',seat:0,kind:'yes',t:t++},
    {type:'runTwiceVote',by:'B',seat:1,kind:'yes',t:t++},
    {type:'show',by:'A',seat:0,t:t++,json:D.showJson(prepared.deck,0)},
    {type:'show',by:'B',seat:1,t:t++,json:D.showJson(prepared.deck,1)},
  );
  return {events,prepared,lastT:t-1};
}

for (const street of ['flop','turn']) test(`fallback after a shared ${street} preserves the common board and deals independent remainders`,()=>{
  const {events,prepared,lastT}=sharedStreetFixture(street);
  const before=E.replay(events);
  assert.deepEqual(before.ignored,[]);
  const shared=street==='flop'?3:4;
  assert.deepEqual(before.state.hand.boards[0].slice(0,shared),prepared.deck.board.slice(0,shared));
  assert.deepEqual(before.state.hand.boards[1],prepared.deck.board.slice(0,shared));
  const after=E.replay(events.concat({type:'board',by:'A',t:lastT+E.FRESH_MS,json:'{"fresh":1}'}));
  assert.equal(after.state.hand.phase,'runTwiceReady');
  assert.deepEqual(after.state.hand.boards[0].slice(0,shared),after.state.hand.boards[1].slice(0,shared));
  assert.equal(after.state.hand.fallback.runs[0].from,shared);
  assert.equal(after.state.hand.fallback.runs[1].from,shared);
  const unique=new Set([].concat(after.state.hand.boards[0],after.state.hand.boards[1].slice(shared),...Object.values(after.state.hand.cards)));
  assert.equal(unique.size,4+5+(5-shared));
});

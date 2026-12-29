const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','cash.html'),'utf8');
function fn(name,next,extra={}){
 const start=source.indexOf('function '+name); if(start<0)throw new Error(name+' missing');
 const nextMarker=next.includes('function ')?next:'function '+next;
 const end=source.indexOf(nextMarker,start); if(end<0)throw new Error(next+' missing');
 const context={...extra,result:null}; vm.createContext(context); vm.runInContext(source.slice(start,end)+'\nresult='+name+';',context); return context.result;
}
const hand={
 no:7,sb:5,bb:10,sbSeat:1,bbSeat:2,straddleSeat:3,straddleAmount:20,button:0,kind:'showdown',pot:140,
 players:[0,1,2,3].map((seat)=>({seat,name:'P'+seat,start:100})),
 actions:[
  {seat:0,name:'P0',street:'preflop',kind:'call',amount:20,potBefore:35},
  {seat:1,name:'P1',street:'preflop',kind:'fold',amount:0,potBefore:55},
  {seat:2,name:'P2',street:'preflop',kind:'call',amount:20,potBefore:55},
  {seat:3,name:'P3',street:'preflop',kind:'check',amount:0,potBefore:65},
  {seat:2,name:'P2',street:'flop',kind:'bet',amount:25,potBefore:65},
  {seat:3,name:'P3',street:'flop',kind:'fold',amount:0,potBefore:90},
  {seat:0,name:'P0',street:'flop',kind:'call',amount:25,potBefore:90},
 ],
 board:[0,5,10,15,20],boards:null,net:{0:40,1:-5,2:-45,3:-20},seats:{0:{},1:{folded:true},2:{},3:{folded:true}},cards:{0:[1,2]},names:{0:'Pair'},pots:[]
};
const replaySnapshots=fn('replaySnapshots','handMatchesFilters',{chipsText:String,VERB:{call:'called',fold:'folded',check:'checked',bet:'bet'},handWinnerText:()=> 'P0 won'});
const handMatchesFilters=fn('handMatchesFilters','publicHandText');
const publicHandText=fn('publicHandText','async function sharePublicHand',{chipsText:String,handWinnerText:()=> 'P0 won',STREET_LABEL:{preflop:'Preflop',flop:'Flop'},VERB:{call:'called',fold:'folded',check:'checked',bet:'bet'},cardText:c=>'C'+c});

test('action replay reconstructs forced posts, pot, street bets, and final stacks',()=>{
 const snaps=replaySnapshots(hand);
 assert.equal(snaps[0].pot,35); assert.deepEqual(JSON.parse(JSON.stringify(snaps[0].stacks)),{0:100,1:95,2:90,3:80});
 assert.equal(snaps[1].pot,55); assert.equal(snaps[1].stacks[0],80);
 const flopBet=snaps.find(s=>s.label.includes('P2 bet')); assert.equal(flopBet.street,'flop'); assert.equal(flopBet.pot,90); assert.equal(flopBet.stacks[2],55);
 const final=snaps.at(-1); assert.equal(final.street,'result'); assert.deepEqual(JSON.parse(JSON.stringify(final.stacks)),{0:140,1:95,2:55,3:80});
});

test('combined filters support player result, bookmark, all-in, showdown, and pot',()=>{
 const marks=new Set([7]),base={player:'P0',bookmarked:true,allIn:false,showdown:true,result:'won',minPot:100};
 assert.equal(handMatchesFilters(hand,marks,base),true);
 assert.equal(handMatchesFilters(hand,marks,{...base,result:'lost'}),false);
 assert.equal(handMatchesFilters(hand,new Set(),base),false);
 assert.equal(handMatchesFilters(hand,marks,{...base,minPot:200}),false);
 assert.equal(handMatchesFilters(hand,marks,{...base,allIn:true}),false);
});

test('public hand text includes public cards and actions but no local private history',()=>{
 const text=publicHandText(hand);
 assert.match(text,/Hand #7/); assert.match(text,/straddle 20/); assert.match(text,/P0: C1 C2/); assert.doesNotMatch(text,/private|local/i);
});

test('local private-card history caps at 200 and isolates table and browser identity',()=>{
 const start=source.indexOf("const PRIVATE_HISTORY_KEY"); const end=source.indexOf('const pastGames',start); assert.ok(start>0&&end>start);
 const store=new Map(),localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const context={localStorage,isMulti:()=>true,link:{gid:'table1'},myUid:()=> 'U1',toast:()=>{},render:()=>{},result:null}; vm.createContext(context);
 vm.runInContext(source.slice(start,end)+'\nresult={privateHistory,rememberPrivateHand,localPrivateForHand,clearPrivateHistory};',context);
 for(let handNo=1;handNo<=205;handNo++) context.result.rememberPrivateHand({table:'table1',uid:'U1',hand:handNo,seat:0,cards:[1,2]});
 assert.equal(context.result.privateHistory().length,200);
 context.result.rememberPrivateHand({table:'table1',uid:'U1',hand:205,seat:0,cards:[3,4]}); assert.equal(context.result.privateHistory().length,200); assert.deepEqual(Array.from(context.result.localPrivateForHand(205).cards),[3,4]);
 context.myUid=()=> 'U2'; assert.equal(context.result.localPrivateForHand(205),null);
 context.myUid=()=> 'U1'; context.link={gid:'table2'}; assert.equal(context.result.localPrivateForHand(205),null);
 context.result.clearPrivateHistory(); assert.equal(context.result.privateHistory().length,0);
 assert.doesNotMatch(source.slice(start,end),/firebase|sendPrivate|\.set\(/i);
});

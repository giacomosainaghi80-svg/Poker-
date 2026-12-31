const STORAGE_KEY = 'pokerV3TestThemeLab2';
const Story = window.PokerThemeStory;
const Odds = window.PokerOdds;

const THEMES = {
  casino: {
    name: 'Private Casino',
    variants: ['The Arrival', 'The Sharks', 'The High Roller'],
    vector: ['casino-arrival.svg', 'casino-predators.svg', 'casino-highroller.svg'],
    real: ['casino-arrival-real.webp', 'casino-predators-real.webp', 'casino-highroller-real.webp'],
    table: 'table-casino.svg',
  },
  clockwork: {
    name: 'Clockwork',
    variants: ['Calibration', 'Pressure', 'Verdict'],
    vector: ['clockwork-calibration.svg', 'clockwork-pressure.svg', 'clockwork-verdict.svg'],
    real: ['clockwork-calibration-real.webp', 'clockwork-pressure-real.webp', 'clockwork-verdict-real.webp'],
    table: 'table-clockwork.svg',
  },
  wonderland: {
    name: 'Wonderland',
    variants: ['The Tea Table', 'The Queen’s Verdict', 'The Cheshire Abyss'],
    vector: ['wonderland-back.svg', 'wonderland-back.svg', 'wonderland-back.svg'],
    real: ['wonderland-tea-real.webp', 'wonderland-queen-real.webp', 'wonderland-abyss-real.webp'],
    table: 'table-wonderland.svg',
  },
  skybound: {
    name: 'Skybound Oath',
    variants: ['First Flight', 'The Elder Ruins', 'The Nameless Depth'],
    vector: ['skybound-dawn.svg', 'skybound-ruins.svg', 'skybound-depths.svg'],
    real: ['skybound-dawn-real.webp', 'skybound-ruins-real.webp', 'skybound-depths-real.webp'],
    table: 'table-skybound.svg',
  },
  dystopia: {
    name: 'Neon Labyrinth',
    variants: ['Night Market', 'The Broadcast', 'No Exit'],
    vector: ['dystopia-market.svg', 'dystopia-broadcast.svg', 'dystopia-maze.svg'],
    real: ['dystopia-market-real.webp', 'dystopia-broadcast-real.webp', 'dystopia-maze-real.webp'],
    table: 'table-dystopia.svg',
  },
};

const SCENARIOS = {
  balanced: {
    name: 'Balanced coin flip', pot: 2000, allInBoard: 0,
    players: [{ name:'Anna', stack:0, cards:['A♠','K♠'] }, { name:'Marco', stack:0, cards:['Q♥','Q♦'] }],
    board: ['10♠','J♣','4♦','2♠','Q♣'],
    context: { shortStackBB:50, stackRatio:1.15, potSignificance:1, atRisk:false },
  },
  short: {
    name: 'Short-stack survival', pot: 1260, allInBoard: 3,
    players: [{ name:'Sofia', stack:0, cards:['7♠','7♦'] }, { name:'Luca', stack:1180, cards:['A♥','K♥'] }],
    board: ['2♣','6♠','9♦','3♣','7♥'],
    context: { shortStackBB:6, stackRatio:5.2, potSignificance:.72, atRisk:true },
  },
  cooler: {
    name: 'Aces against kings', pot: 3880, allInBoard: 0,
    players: [{ name:'Anna', stack:0, cards:['A♠','A♥'] }, { name:'Marco', stack:0, cards:['K♠','K♦'] }],
    board: ['2♣','8♦','10♠','4♥','K♣'],
    context: { shortStackBB:34, stackRatio:1.4, potSignificance:1.75, rivered:true, lostWhileAhead:true },
  },
  rivalry: {
    name: 'Repeated rival · Creator hand', pot: 2740, allInBoard: 3,
    players: [{ name:'Giacomo', stack:0, cards:['J♥','5♥'] }, { name:'Duke', stack:0, cards:['Q♠','Q♣'] }],
    board: ['A♥','7♥','2♣','9♦','3♥'],
    context: { shortStackBB:18, stackRatio:2.2, potSignificance:1.35, rivalryLosses:3, rivered:true },
  },
  multiway: {
    name: 'Three-way pressure', pot: 4620, allInBoard: 3,
    players: [{ name:'Anna', stack:0, cards:['A♠','K♠'] }, { name:'Marco', stack:0, cards:['Q♥','Q♦'] }, { name:'Sofia', stack:0, cards:['J♣','10♣'] }],
    board: ['9♣','8♠','4♦','2♠','7♣'],
    context: { shortStackBB:14, stackRatio:3.1, potSignificance:2.05, playerCount:3, atRisk:true },
  },
  bustout: {
    name: 'Player faces elimination', pot: 3160, allInBoard: 4,
    players: [{ name:'Luca', stack:0, cards:['A♦','J♦'] }, { name:'Duke', stack:1420, cards:['9♠','9♥'] }],
    board: ['J♣','8♣','5♠','2♦','9♦'],
    context: { shortStackBB:4, stackRatio:7.4, potSignificance:1.6, atRisk:true, bustOut:true, lostInitialBuyIn:true, rebuyCount:2, lostWhileAhead:true, rivered:true },
  },
};

const DEFAULTS = {
  theme:'clockwork', treatment:'real', variant:'story', scenario:'balanced', storyTone:'auto', previousTone:'auto',
  allInsSeen:4, tableScale:88, tableArt:true, moment:'quiet', level:'1', copy:'full', emoji:true,
  art:118, dark:25, glow:72, texture:78, particles:58, motion:72, speed:100,
  reduced:false, autoCalm:true, sound:true, volume:55, storyNonce:0,
};

const lab = document.querySelector('#lab');
const scene = document.querySelector('#scene');
const controls = document.querySelector('#controls');
const status = document.querySelector('#status');
const performanceBadge = document.querySelector('#performance');
const inputKeys = Object.keys(DEFAULTS).filter(key => key !== 'storyNonce');
const inputs = Object.fromEntries(inputKeys.map(key => [key, document.querySelector('#' + key)]));
const outputs = Object.fromEntries(['art','dark','glow','texture','particles','motion','speed','volume','allInsSeen','tableScale'].map(key => [key, document.querySelector('#' + key + 'Out')]));
let state = loadState();
let storyHistory = state.storyHistory || { previousTone:null, seenToneCounts:{ cheerful:0,mild:0,dark:0,horror:0 } };
let currentStory = null;
let currentStorySignature = null;
let rotateIndex = 0;
let sequenceTimers = [];
let sceneTimer = 0;
let audio = null;
let fallback = 'full';

function loadState() {
  try { return sanitize(Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(STORAGE_KEY)))); }
  catch (error) { return { ...DEFAULTS }; }
}

function sanitize(value) {
  const result = { ...DEFAULTS };
  if (THEMES[value.theme]) result.theme=value.theme;
  if (['vector','real','compare'].includes(value.treatment)) result.treatment=value.treatment;
  if (['story','0','1','2','rotate'].includes(String(value.variant))) result.variant=String(value.variant);
  if (SCENARIOS[value.scenario]) result.scenario=value.scenario;
  if (['auto',...Story.TONES].includes(value.storyTone)) result.storyTone=value.storyTone;
  if (['auto',...Story.TONES].includes(value.previousTone)) result.previousTone=value.previousTone;
  if (['quiet','allin','reveal','river','showdown','winner'].includes(value.moment)) result.moment=value.moment;
  if (['0','1','2','3'].includes(String(value.level))) result.level=String(value.level);
  if (['full','minimal','none'].includes(value.copy)) result.copy=value.copy;
  for(const key of ['emoji','reduced','autoCalm','sound','tableArt']) result[key]=value[key]===undefined?result[key]:!!value[key];
  for(const [key,min,max] of [['allInsSeen',0,15],['tableScale',78,100],['art',0,130],['dark',0,75],['glow',0,150],['texture',0,130],['particles',0,150],['motion',0,150],['speed',40,180],['volume',0,100],['storyNonce',0,100000]]){
    const number=Number(value[key]); if(Number.isFinite(number)) result[key]=Math.max(min,Math.min(max,Math.round(number)));
  }
  if(value.storyHistory&&typeof value.storyHistory==='object') result.storyHistory=value.storyHistory;
  return result;
}

function parseCard(text) {
  const ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A'], suits='♠♥♦♣';
  const rank=ranks.indexOf(text.slice(0,-1)), suit=suits.indexOf(text.slice(-1));
  if(rank<0||suit<0) throw new Error('Bad scenario card: '+text);
  return rank*4+suit;
}
const cardIds = cards => cards.map(parseCard);
const redCard = card => /[♥♦]/.test(card);
const percent = value => value>=.995?'100%':value<=.005?'0%':Math.round(value*100)+'%';

function scenarioData() { return SCENARIOS[state.scenario] || SCENARIOS.balanced; }
function scenarioOdds(scenario, board) { return Odds.runout(scenario.players.map(player=>cardIds(player.cards)),cardIds(board),[]); }
function winners(scenario) {
  const board=cardIds(scenario.board), scores=scenario.players.map(player=>Odds.evalHand(cardIds(player.cards).concat(board))), best=Math.max(...scores);
  return scores.map((score,index)=>score===best?index:-1).filter(index=>index>=0);
}

function storyContext() {
  const scenario=scenarioData(), start=scenarioOdds(scenario,scenario.board.slice(0,scenario.allInBoard));
  const spread=Math.max(...start.eq)-Math.min(...start.eq);
  return Object.assign({},scenario.context,{
    seed:`${state.theme}:${state.scenario}:${state.storyNonce}`,
    handNo:state.storyNonce+1,
    allInsSeen:state.allInsSeen,
    playerCount:scenario.players.length,
    startEquity:Math.min(...start.eq),
    equitySpread:spread,
    previousTone:state.previousTone==='auto'?storyHistory.previousTone:state.previousTone,
    seenToneCounts:storyHistory.seenToneCounts,
    forcedTone:state.storyTone==='auto'?null:state.storyTone,
  });
}

function chooseStory(advance=false) {
  if(advance) state.storyNonce++;
  const signature=JSON.stringify([state.theme,state.scenario,state.storyTone,state.previousTone,state.allInsSeen,state.storyNonce]);
  if(!advance&&currentStory&&currentStorySignature===signature)return currentStory;
  currentStory=Story.select(state.theme,storyContext());currentStorySignature=signature;
  if(advance){ storyHistory=Story.nextHistory(storyHistory,currentStory); state.storyHistory=storyHistory; }
  return currentStory;
}

function activeVariant(advance=false) {
  const story=chooseStory(advance&&state.variant==='story');
  if(state.variant==='story') return story.variant;
  if(state.variant==='rotate'){ if(advance)rotateIndex=(rotateIndex+1)%3; return rotateIndex; }
  return Number(state.variant)||0;
}

function syncInputs(){
  for(const [key,input] of Object.entries(inputs)){if(!input)continue;if(input.type==='checkbox')input.checked=!!state[key];else input.value=String(state[key]);}
  rebuildVariants(); updateOutputs();
}
function rebuildVariants(){
  const select=inputs.variant,wanted=state.variant; while(select.firstChild)select.firstChild.remove();
  const automatic=document.createElement('option');automatic.value='story';automatic.textContent='Automatic from the hand story';select.append(automatic);
  THEMES[state.theme].variants.forEach((name,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=(index+1)+' · '+name;select.append(option);});
  const rotate=document.createElement('option');rotate.value='rotate';rotate.textContent='Rotate without story rules';select.append(rotate);select.value=wanted;
}
function updateOutputs(){for(const key of ['art','dark','glow','texture','particles','motion','speed','volume'])outputs[key].textContent=state[key]+'%';outputs.allInsSeen.textContent=state.allInsSeen;outputs.tableScale.textContent=state.tableScale+'%';}
function asset(theme,treatment,variant){const file=THEMES[theme][treatment==='real'?'real':'vector'][variant];return `url("themes/${file}")`;}

function applyState(){
  const story=chooseStory(false),variant=activeVariant(false),scenario=scenarioData();
  lab.dataset.theme=state.theme;lab.dataset.treatment=state.treatment;lab.dataset.variant=String(variant);lab.dataset.moment=state.moment;lab.dataset.level=state.level;lab.dataset.copy=state.copy;lab.dataset.emoji=String(state.emoji);lab.dataset.tone=story.tone;
  const cardBack=Story.cardBack(state.theme,'theme-lab',state.allInsSeen);lab.dataset.cardBack=cardBack.key;lab.dataset.cardBackRare=cardBack.rare?'1':'0';
  lab.classList.toggle('reduced',state.reduced);lab.classList.toggle('force-motion',!state.reduced);lab.classList.toggle('table-art-off',!state.tableArt);
  lab.style.setProperty('--vector-image',asset(state.theme,'vector',variant));lab.style.setProperty('--real-image',asset(state.theme,'real',variant));lab.style.setProperty('--table-image',`url("themes/${THEMES[state.theme].table}")`);lab.style.setProperty('--table-scale',state.tableScale/100);
  lab.style.setProperty('--art-strength',state.art/100);lab.style.setProperty('--art-light',.55+state.art/100*.55);lab.style.setProperty('--darkness',state.dark/100);lab.style.setProperty('--glow',state.glow/100);lab.style.setProperty('--texture',state.texture/100);
  const levelScale=[0,.78,1.12,1.42][Number(state.level)]||0;lab.style.setProperty('--particles',Math.min(1.7,state.particles/100*levelScale));lab.style.setProperty('--motion',Math.min(1.7,state.motion/100*levelScale));lab.style.setProperty('--speed',state.speed/100);lab.style.setProperty('--story-pressure',story.pressure);lab.style.setProperty('--pressure-scale',1+story.pressure*.06);lab.style.setProperty('--pressure-contrast',1+story.pressure*.24);lab.style.setProperty('--piston-travel',(12+story.pressure*18)+'%');lab.style.setProperty('--steam-alpha',.18+story.pressure*.48);lab.style.setProperty('--steam-scale',1+story.pressure*.6);
  document.querySelector('#worldName').textContent=THEMES[state.theme].name+' · '+story.chapter;
  document.querySelector('#storyChapter').textContent=story.chapter;
  document.querySelector('#storyReason').textContent=story.tone+' · '+(story.reasons[0]||'seeded variation');
  document.querySelector('#decisionTone').textContent=story.tone[0].toUpperCase()+story.tone.slice(1)+' · '+story.chapter;
  document.querySelector('#decisionWhy').textContent=(story.reasons.length?story.reasons.join('; '):'Seeded variation keeps this chapter discoverable.')+(story.horrorUnlocked?' Horror is unlocked.':'');
  updateOutputs(); updateSceneImage(); updateWatchTarget(state.moment,scenario); renderTableScenario(scenario);
}
function updateWatchTarget(moment=state.moment,scenario=scenarioData()){
  const decisive=moment==='showdown'||moment==='winner';
  const target=decisive?(winners(scenario)[0]||0):(scenario.context.atRisk?0:Math.min(1,scenario.players.length-1));
  lab.dataset.watchSeat=String(target);
}
function finalCategory(scenario){const win=winners(scenario)[0];return Odds.category(Odds.evalHand(cardIds(scenario.players[win].cards).concat(cardIds(scenario.board))));}
function momentVariant(moment){
  const base=activeVariant(false),story=currentStory||chooseStory(false),scenario=scenarioData();
  if(state.variant!=='story')return base;
  if(state.theme==='casino'){if(moment==='river'&&(story.tone==='dark'||story.tone==='horror'))return 1;if(moment==='winner'||moment==='showdown')return 2;}
  if(state.theme==='clockwork'){if(moment==='river'&&(story.tone==='dark'||story.tone==='horror'))return 1;if((moment==='showdown'||moment==='winner')&&(finalCategory(scenario)>=2||story.tone==='horror'))return 2;}
  if(state.theme==='wonderland'){if(story.tone==='horror'||scenario.players.some(player=>player.cards.join('')==='J♥5♥'))return 2;if(story.tone==='dark'||moment==='showdown')return 1;}
  if(state.theme==='skybound'){if(story.tone==='horror')return 2;if(story.tone==='dark'||moment==='showdown')return 1;if(moment==='winner'&&finalCategory(scenario)>=5)return 2;}
  if(state.theme==='dystopia'){if(story.tone==='horror')return 2;if(story.tone==='dark'||moment==='river'||moment==='showdown')return 1;if(moment==='winner'&&scenario.context.rivered)return 2;}
  return base;
}
function updateSceneImage(moment=state.moment){const variant=momentVariant(moment),treatment=state.treatment==='vector'?'vector':'real';scene.style.setProperty('--scene-image',asset(state.theme,treatment,variant));}

function readInputs(){
  const previousTheme=state.theme;
  for(const [key,input] of Object.entries(inputs)){if(!input)continue;state[key]=input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value;}
  state=sanitize(state);
  if(previousTheme!==state.theme){state.variant='story';rotateIndex=0;rebuildVariants();inputs.variant.value='story';}
  applyState();
}
function openControls(open){lab.classList.toggle('controls-open',open);if(open)controls.querySelector('select,button,input')?.focus({preventScroll:true});else document.querySelector('#showControls').focus({preventScroll:true});}
document.querySelector('#showControls').addEventListener('click',()=>openControls(true));document.querySelector('#openControls').addEventListener('click',()=>openControls(true));document.querySelector('#closeControls').addEventListener('click',()=>openControls(false));controls.addEventListener('input',readInputs);controls.addEventListener('change',readInputs);

function makeCard(text,className='') { const card=document.createElement('b');card.className=className+(redCard(text)?' red':'');card.textContent=text;return card; }
function renderBoard(container,cards,hiddenRiver=false){container.replaceChildren();cards.forEach(card=>container.append(makeCard(card)));if(hiddenRiver)container.append(makeCard('?','hidden-card'));}
function renderTableScenario(scenario,stage='turn'){
  const boards={allin:scenario.board.slice(0,scenario.allInBoard),flop:scenario.board.slice(0,3),turn:scenario.board.slice(0,4),river:scenario.board.slice(0,4),final:scenario.board.slice()};
  const shown=boards[stage]||boards.turn,hiddenRiver=stage!=='final';
  const tableBoard=document.querySelector('.board');renderBoard(tableBoard,shown,hiddenRiver);
  document.querySelector('.pot strong').textContent=scenario.pot.toLocaleString();document.querySelector('.pot span').textContent=scenario.name;
  const seatBox=document.querySelector('.demo-seats');seatBox.replaceChildren();const eq=scenarioOdds(scenario,shown);
  scenario.players.forEach((player,index)=>{const row=document.createElement('article'),name=document.createElement('span'),stack=document.createElement('strong'),detail=document.createElement('small');name.textContent=player.name;stack.textContent=player.stack.toLocaleString();detail.textContent=percent(eq.eq[index])+' · '+player.cards.join(' ');row.append(name,stack,detail);seatBox.append(row);});
  const hero=scenario.players[0];document.querySelector('.demo-action strong').textContent=hero.cards.join(' ');document.querySelector('.demo-action span').textContent=percent(eq.eq[0])+' to win'+(stage==='final'?' on the final board':' from here');document.querySelector('.last-action').textContent=(stage==='river'?'River card face down · ':stage==='final'?'Final board · ':stage[0].toUpperCase()+stage.slice(1)+' · ')+scenario.pot.toLocaleString()+' chips';
}

function momentBoard(scenario,moment){if(moment==='allin'||moment==='reveal')return scenario.board.slice(0,scenario.allInBoard);if(moment==='river')return scenario.board.slice(0,4);return scenario.board.slice();}
function renderShowdown(moment){
  const scenario=scenarioData(),board=momentBoard(scenario,moment),odds=scenarioOdds(scenario,board),win=winners(scenario),final=board.length===5;
  document.querySelector('#scenePot').textContent='Main pot · '+scenario.pot.toLocaleString()+' chips';
  const players=document.querySelector('#scenePlayers');players.replaceChildren();
  scenario.players.forEach((player,index)=>{const row=document.createElement('article');if(final&&win.includes(index))row.classList.add('winner');const name=document.createElement('strong');name.textContent=player.name;const cards=document.createElement('div');player.cards.forEach(card=>cards.append(makeCard(card)));const chance=document.createElement('span');chance.textContent=final?(win.includes(index)?'WINNER':Odds.handName(cardIds(player.cards).concat(cardIds(board)))):percent(odds.eq[index])+' to win';row.append(name,cards,chance);players.append(row);});
  const boardBox=document.querySelector('#sceneBoard');renderBoard(boardBox,board,moment==='river');
  const result=document.querySelector('#sceneResult');
  if(moment==='river'){const outs=(odds.outs||[]).map((cards,index)=>cards.length?scenario.players[index].name+': '+cards.slice(0,7).map(Odds.cardName).join(' ')+(cards.length>7?' +'+(cards.length-7):''):null).filter(Boolean);result.textContent=outs.length?'River outs · '+outs.join(' · '):'Only the river remains.';}
  else if(final){const names=win.map(index=>scenario.players[index].name);const hand=Odds.handName(cardIds(scenario.players[win[0]].cards).concat(cardIds(board)));result.textContent=names.join(' & ')+' win'+(names.length===1?'s':'')+' with '+hand.toLowerCase()+'.';}
  else result.textContent=scenario.players.length+' hands are locked in. The board will decide.';
  const fact=document.querySelector('#sceneFact');fact.textContent=final?'Final board · verified by the poker evaluator':odds.eq.map((value,index)=>scenario.players[index].name+' '+percent(value)).join(' · ');
}

function sceneDuration(moment){const level=Number(state.level);if(!level)return 600;const base={allin:[0,2100,2900,3900],reveal:[0,1900,2700,3600],river:[0,2700,4000,5200],showdown:[0,2500,3800,5000],winner:[0,2800,4200,5500]}[moment];return Math.round((base?base[level]:2400)/(state.speed/100));}
function setSceneCopy(moment){
  const story=currentStory||chooseStory(false),scenario=scenarioData();
  const winnerNames=winners(scenario).map(index=>scenario.players[index].name);const titles={allin:'ALL IN',reveal:'CARDS LOCKED',river:'ONE CARD REMAINS',showdown:'FINAL SHOWDOWN',winner:winnerNames.join(' & ')+(winnerNames.length===1?' WINS':' WIN')};
  document.querySelector('#sceneLabel').textContent=THEMES[state.theme].variants[momentVariant(moment)].toUpperCase();document.querySelector('#sceneTitle').textContent=titles[moment]||'ALL IN';document.querySelector('#sceneSubtitle').textContent=story.line;renderShowdown(moment);
}
function clearTimers(){sequenceTimers.forEach(clearTimeout);sequenceTimers=[];clearTimeout(sceneTimer);}
function hideScene(){clearTimeout(sceneTimer);scene.hidden=true;document.querySelector('#skipScene').hidden=true;state.moment='quiet';inputs.moment.value='quiet';lab.dataset.moment='quiet';}
function showMoment(moment,fromSequence=false){
  clearTimeout(sceneTimer);if(moment==='quiet'||state.level==='0'){hideScene();return;}
  if(!fromSequence)applyState();
  state.moment=moment;inputs.moment.value=moment;lab.dataset.moment=moment;updateWatchTarget(moment);updateSceneImage();setSceneCopy(moment);const duration=sceneDuration(moment);scene.style.setProperty('--scene-ms',duration+'ms');scene.hidden=true;void scene.offsetWidth;scene.hidden=false;document.querySelector('#skipScene').hidden=false;playSound(moment);sceneTimer=setTimeout(()=>{if(!fromSequence)hideScene();},duration+80);
}
document.querySelector('#runMoment').addEventListener('click',()=>{openControls(false);showMoment(inputs.moment.value);});
function showNormalRunout(stage){clearTimeout(sceneTimer);scene.hidden=true;document.querySelector('#skipScene').hidden=true;lab.dataset.moment=stage;updateWatchTarget(stage);renderTableScenario(scenarioData(),stage);}
document.querySelector('#runSequence').addEventListener('click',()=>{
  clearTimers();openControls(false);activeVariant(true);applyState();
  const target=[0,12000,19000,28000][Number(state.level)]||12000;
  const schedule=(fraction,fn)=>sequenceTimers.push(setTimeout(fn,Math.round(target*fraction/(state.speed/100))));
  schedule(0,()=>showMoment('allin',true));
  schedule(.11,()=>showMoment('reveal',true));
  schedule(.28,()=>showNormalRunout('flop'));
  schedule(.45,()=>showNormalRunout('turn'));
  schedule(.59,()=>showNormalRunout('river'));
  schedule(.65,()=>showMoment('river',true));
  schedule(.80,()=>showNormalRunout('final'));
  schedule(.84,()=>showMoment('showdown',true));
  schedule(.94,()=>showMoment('winner',true));
  schedule(1.08,()=>{hideScene();renderTableScenario(scenarioData(),'turn');});
});
document.querySelector('#skipScene').addEventListener('click',()=>{clearTimers();hideScene();setStatus('Presentation skipped on this phone.');});

function audioContext(){if(!audio)audio=new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();return audio;}
function tone(ctx,type,start,from,to,duration,gain){const oscillator=ctx.createOscillator(),volume=ctx.createGain();oscillator.type=type;oscillator.frequency.setValueAtTime(from,start);oscillator.frequency.exponentialRampToValueAtTime(Math.max(1,to),start+duration);volume.gain.setValueAtTime(.0001,start);volume.gain.exponentialRampToValueAtTime(Math.max(.0001,gain),start+.012);volume.gain.exponentialRampToValueAtTime(.0001,start+duration);oscillator.connect(volume).connect(ctx.destination);oscillator.start(start);oscillator.stop(start+duration+.02);}
function noise(ctx,start,duration,gain,frequency){const length=Math.max(1,Math.floor(ctx.sampleRate*duration)),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/length,2);const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),volume=ctx.createGain();source.buffer=buffer;filter.type='lowpass';filter.frequency.value=frequency;volume.gain.value=gain;source.connect(filter).connect(volume).connect(ctx.destination);source.start(start);}
function playSound(moment){if(!state.sound||state.volume<=0)return;try{const ctx=audioContext(),now=ctx.currentTime+.015,v=state.volume/100,toneName=(currentStory||{}).tone;if(state.theme==='casino'){if(moment==='river'){tone(ctx,'sine',now,72,52,.8,.18*v);tone(ctx,'triangle',now+.55,900,520,1.1,.08*v);}else if(moment==='winner'){noise(ctx,now,.14,.18*v,1100);[0,.1,.2,.34].forEach((d,i)=>tone(ctx,'triangle',now+d,190+i*45,130,.18,.11*v));tone(ctx,'sine',now+.52,82,58,1.3,.22*v);}else{noise(ctx,now,.1,.12*v,850);tone(ctx,'sine',now+.04,110,74,.7,.15*v);}}else if(state.theme==='clockwork'){const count=moment==='winner'?8:moment==='river'?12:5;for(let i=0;i<count;i++)tone(ctx,'square',now+i*.1,1350-i*40,900-i*24,.035,.035*v);if(moment==='winner'||moment==='showdown'){noise(ctx,now+.65,.55,.12*v,650);tone(ctx,'triangle',now+.82,220,82,.65,.24*v);}if(toneName==='horror'){tone(ctx,'sine',now+.2,62,54,1.4,.16*v);tone(ctx,'sine',now+.72,58,49,1.2,.12*v);}}else if(state.theme==='skybound'){noise(ctx,now,moment==='winner'?.9:.55,.12*v,moment==='river'?520:780);tone(ctx,'sine',now,110,54,1.6,.17*v);tone(ctx,'triangle',now+.18,620,210,.85,.1*v);if(moment==='river'||moment==='winner'){noise(ctx,now+.42,.7,.2*v,1700);tone(ctx,'sawtooth',now+.5,92,38,1.25,.13*v);}if(toneName==='horror')tone(ctx,'sine',now+.74,48,31,1.8,.19*v);}else if(state.theme==='dystopia'){const pulses=moment==='winner'?9:moment==='river'?7:4;for(let i=0;i<pulses;i++)tone(ctx,i%2?'square':'sawtooth',now+i*.105,180+i*32,72+i*11,.075,.045*v);noise(ctx,now,.35,.1*v,2400);if(moment==='river'||moment==='showdown')tone(ctx,'sine',now+.36,1240,84,1.1,.16*v);if(toneName==='horror'){tone(ctx,'square',now+.2,57,43,1.4,.12*v);tone(ctx,'sine',now+.9,880,55,.5,.09*v);}}else{[0,.16,.39,.71].forEach((d,i)=>tone(ctx,'sine',now+d,[880,660,990,550][i],[660,440,770,330][i],.45,.075*v));if(moment==='winner')tone(ctx,'sine',now+.8,160,95,1.2,.16*v);}}catch(error){setStatus('Sound is unavailable on this browser.');}}

function configForExport(){const story=currentStory||chooseStory(false);return{schema:2,theme:state.theme,treatment:state.treatment,variantMode:state.variant,story,scenario:state.scenario,allInsSeen:state.allInsSeen,previousTone:state.previousTone,intensity:Number(state.level),table:{scale:state.tableScale,art:state.tableArt},theatricalCopy:state.copy,decorativeSuits:state.emoji,tuning:{art:state.art,darkness:state.dark,glow:state.glow,texture:state.texture,particles:state.particles,motion:state.motion,speed:state.speed},accessibility:{reducedMotion:state.reduced,autoPerformanceFallback:state.autoCalm},audio:{enabled:state.sound,volume:state.volume}};}
function setStatus(message){status.textContent=message;clearTimeout(setStatus.timer);setStatus.timer=setTimeout(()=>{if(status.textContent===message)status.textContent='';},3500);}
document.querySelector('#saveConfig').addEventListener('click',()=>{state.storyHistory=storyHistory;localStorage.setItem(STORAGE_KEY,JSON.stringify(state));setStatus('Saved on this phone.');});
document.querySelector('#copyConfig').addEventListener('click',async()=>{const text=JSON.stringify(configForExport(),null,2);try{await navigator.clipboard.writeText(text);setStatus('Configuration JSON copied.');}catch(error){const area=document.createElement('textarea');area.value=text;area.setAttribute('readonly','');document.body.append(area);area.select();const copied=document.execCommand('copy');area.remove();setStatus(copied?'Configuration JSON copied.':'Copy is blocked on this browser.');}});
document.querySelector('#resetConfig').addEventListener('click',()=>{state={...DEFAULTS};storyHistory={previousTone:null,seenToneCounts:{cheerful:0,mild:0,dark:0,horror:0}};rotateIndex=0;localStorage.removeItem(STORAGE_KEY);syncInputs();applyState();setStatus('Defaults restored.');});

let lastFrame=performance.now(),frames=0,lowWindows=0,highWindows=0;function frame(now){frames++;if(now-lastFrame>=1000){const fps=Math.round(frames*1000/(now-lastFrame));frames=0;lastFrame=now;performanceBadge.querySelector('strong').textContent=fps+' FPS';if(state.autoCalm&&!state.reduced){if(fps<24){lowWindows++;highWindows=0;}else if(fps<38){lowWindows+=.5;highWindows=0;}else if(fps>52){highWindows++;lowWindows=Math.max(0,lowWindows-1);}else{lowWindows=Math.max(0,lowWindows-.25);highWindows=0;}if(lowWindows>=5)setFallback('static');else if(lowWindows>=2)setFallback('reduced');else if(highWindows>=4)setFallback('full');}else setFallback('full');}requestAnimationFrame(frame);}
function setFallback(next){if(fallback===next)return;fallback=next;lab.classList.remove('fallback-reduced','fallback-static');if(next!=='full')lab.classList.add('fallback-'+next);performanceBadge.querySelector('span').textContent=next==='full'?'Full detail':next==='reduced'?'Reduced detail':'Static fallback';}

syncInputs();applyState();requestAnimationFrame(frame);

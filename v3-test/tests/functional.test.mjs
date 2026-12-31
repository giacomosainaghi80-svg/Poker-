import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const ROOT = new URL('../', import.meta.url);
const text = async (path) => readFile(new URL(path, ROOT), 'utf8');

test('functional V3 modes link to real local pages', async () => {
  const home = await text('src/home.js');
  assert.match(home, /href: 'point\.html'/);
  assert.match(home, /href: 'cash\.html'/);
  assert.match(home, /href: 'cash\.html\?mode=dealt'/);
});

test('cash and point browser storage are isolated from V2', async () => {
  const cash = await text('cash.html');
  const point = await text('point.html');
  for (const key of ['pokerV3TestCash', 'pokerV3TestCashSetup', 'pokerV3TestLastTable', 'pokerV3TestPastGames']) assert.match(cash, new RegExp(key));
  assert.match(point, /pokerScoreV3TestP/);
  assert.match(point, /pokerShareV3TestP/);
  assert.doesNotMatch(cash, /const (?:DECK_KEY|RUN_KEY|PEEK_KEY|PAST_KEY)[^\n]*pokerV2/);
  assert.doesNotMatch(point, /const (?:KEY|SHARE_KEY)[^\n]*(?:V2|v2)/);
});

test('every functional Firebase data path is namespaced under V3', async () => {
  const cash = await text('cash.html');
  const point = await text('point.html');
  const pathLiterals = [...cash.matchAll(/['"]((?:tables|rooms|claims|joinCodes|private)\/)/g)].map((match) => match[1]);
  assert.deepEqual(pathLiterals, []);
  for (const path of ['v3/tables/', 'v3/rooms/', 'v3/claims/', 'v3/joinCodes/', 'v3/private/']) assert.match(cash, new RegExp(path.replace('/', '\\/')));
  assert.match(point, /v3\/pointGames\//);
  assert.doesNotMatch(point, /['"]games\//);
});

test('functional V3 removes Call-any and enforces a capped call', async () => {
  const cash = await text('cash.html');
  assert.doesNotMatch(cash, /Call any/);
  assert.match(cash, /Call ' \+ chipsText\(callNow\) \+ ' or less/);
  assert.match(cash, /L\.callAmount > selected\.maxCall/);
  assert.match(cash, /your capped Call was cancelled/i);
});

test('functional V3 exposes guarded All-in both initially and in raise review', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /Review all-in/);
  assert.match(cash, /This commits your complete stack/);
  assert.match(cash, /if \(canRaise\) \{[\s\S]*btnAllIn/);
  assert.match(cash, /confirm\('All-in for '/);
});

test('active-hand functional layout uses the dynamic viewport and hides page scrolling', async () => {
  const css = await text('cash-v3.css');
  const cash = await text('cash.html');
  assert.match(cash, /v3-active-hand/);
  assert.match(css, /body\.v3-active-hand[\s\S]*height:\s*var\(--poker-vh, 100dvh\)/);
  assert.match(css, /body\.v3-active-hand[\s\S]*overflow:\s*hidden/);
  assert.match(css, /#board \.pc[\s\S]*width:\s*min\(52px/);
  assert.match(css, /\.pc\.big[\s\S]*width:\s*clamp\(58px,\s*16vw,\s*68px\)/);
});

test('functional Rail Mode is explicit, one-to-one, verified, and revocable', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /requestRail\(gid, playerUid\)/);
  assert.match(cash, /approveRail\(gid, spectatorUid\)/);
  assert.match(cash, /subscribeRailPrivate/);
  assert.match(cash, /E\.holeMatches\(game, target\.seat/);
  assert.match(cash, /Allow until revoked/);
  assert.match(cash, /if \(game\.hand\) return null/);
  assert.match(cash, /Stop sharing/);
  assert.match(cash, /p\.uid !== myUid\(\)/);
});

test('functional V3 exposes advanced statistics and bookmarked hand review', async () => {
  const cash = await text('cash.html');
  for (const metric of ['VPIP · entered voluntarily', 'PFR · raised before flop', 'Three-bet', 'Aggression factor', 'BB / 100 hands', 'Avg decision', 'Went to showdown', 'Won at showdown', 'Per hour']) {
    assert.match(cash, new RegExp(metric.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(cash, /pokerV3TestMarkedHands/);
  assert.match(cash, /Bookmarked only/);
  assert.match(cash, /Mark hand/);
});

test('functional All-in Show is driven by verified cards, exact equity, relevance, and real facts', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /function chaosRelevance/);
  assert.match(cash, /median/);
  assert.match(cash, /PokerOdds\.runout/);
  assert.match(cash, /E\.holeMatches/);
  assert.match(cash, /function facts/);
  assert.match(cash, /importance/);
  assert.match(cash, /rareTitle/);
  assert.doesNotMatch(cash, /equity:\s*(?:5|18|82|95)/);
});

test('V3 table codes use six unambiguous letters throughout client and rules', async () => {
  const cash = await text('cash.html');
  const sync = await text('src/core/sync.js');
  const rules = await readFile(new URL('../../firebase/database.rules.v3.json', import.meta.url), 'utf8');
  for (const source of [cash, sync, rules]) assert.match(source, /ABCDEFGHJKMNPQRSTUVWXYZ[^\n]*\{6\}/);
  assert.match(cash, /maxLength: 6/);
  assert.doesNotMatch(cash, /5-letter code/);
});

test('Balanced layout fills the viewport and centers cards and actions with a three-row player grid', async () => {
  const cash = await text('cash.html');
  const css = await text('cash-v3.css');
  assert.match(cash, /const seatCols = n => \(n <= 3 \? 1 : n <= 6 \? 2 : 3\)/);
  assert.match(css, /#app > \.toprow[\s\S]*max-height:33dvh/);
  assert.match(css, /\.seats\.cols2,[\s\S]*\.seats\.cols3[\s\S]*grid-auto-rows/);
  assert.match(css, /\.mycards[\s\S]*grid-template-columns:\s*minmax\(68px, 1fr\) auto minmax\(68px, 1fr\)/);
  assert.match(css, /\.actgrid[\s\S]*width:\s*min\(100%, 540px\)/);
});

test('All-in Show defaults to Mild, gates by pot significance, and honors per-phone intensity', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /chaos:\s*1/);
  assert.match(cash, /selected === 1[\s\S]*significance >= 1/);
  assert.match(cash, /selected === 2[\s\S]*significance >= 0\.5/);
  assert.match(cash, /\['0', 'Off'\], \['1', 'Mild'\], \['2', 'Spicy'\], \['3', 'Acid trip/);
  assert.match(cash, /chaosTheme/);
  assert.match(cash, /Christmas theme/);
});

test('All-in Show uses one intensity system with shared timing and an explicit Skip control', async () => {
  const cash = await text('cash.html');
  assert.doesNotMatch(cash, /Classic V2 chaos|V3 broadcast|V3 crazy remix|ALLIN_STYLE|allInStyle/);
  assert.match(cash, /game\.now \|\| now/);
  assert.match(cash, /chaosSkipButton/);
  assert.match(cash, /\[0, 10000, 16000, 25000\]/);
  assert.match(cash, /riverUncertain/);
});

test('functional Run it twice UI votes and deals the engine-selected board', async () => {
  const cash = await text('cash.html');
  const css = await text('cash-v3.css');
  assert.match(cash, /d\.phase === 'runTwiceOffer'/);
  assert.match(cash, /id: 'btnOfferRunTwice'/);
  assert.match(cash, /Running once/);
  assert.match(cash, /d\.phase === 'runTwiceVote'/);
  assert.match(cash, /id: 'btnRunOnce'/);
  assert.match(cash, /id: 'btnRunTwice'/);
  assert.match(cash, /everyone must agree/);
  assert.match(cash, /function runoutBoards/);
  assert.match(cash, /BOARD ' \+ \(index \+ 1\)/);
  assert.match(cash, /DL\.boardJson\(deck, dealBoard\.length, dealRun\)/);
  assert.match(cash, /'action', 'runTwiceVote', 'straddleNext', 'timeout'/);
  assert.match(css, /\.runboard\.dealing/);
  assert.match(css, /\.votestatus/);
});

test('Run it twice uses concise results while history keeps both boards and hands', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /Split boards\./);
  assert.match(cash, /won both boards\./);
  assert.match(cash, /r\.boardNames/);
  assert.match(cash, /h\.boards && h\.boards\.length === 2/);
  assert.match(cash, /B1 ' \+ h\.boardNames\[0\]\[k\]/);
});

test('Run it twice is enabled by default only for app-dealt tables and remains host-configurable', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /runTwiceAllowed: true/);
  assert.match(cash, /check\(more, 'inRunTwice'/);
  assert.match(cash, /id: 'dlgRunTwice'/);
  assert.match(cash, /runTwiceAllowed: DEALT_PAGE && setup\.runTwiceAllowed !== false/);
  assert.match(cash, /o\.runTwiceAllowed = rt\.checked/);
});

test('All-in Show and history preserve both Run-it-twice boards and probabilities', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /r\.boards && r\.boards\.length === 2/);
  assert.match(cash, /h\.boards && h\.boards\.length === 2/);
  assert.match(cash, /Split boards/);
  assert.match(cash, /runoutInfo/);
  assert.doesNotMatch(cash, /SPICY_MS/);
  assert.match(cash, /eqByRun/);
});

test('functional optional UTG straddles offer 2 BB by default with 3 BB and 4 BB choices', async () => {
  const cash = await text('cash.html');
  const css = await text('cash-v3.css');
  assert.match(cash, /check\(more, 'inStraddle'/);
  assert.match(cash, /id: 'dlgStraddle'/);
  assert.match(cash, /function straddleNextControls/);
  assert.match(cash, /\[2,3,4\]\.forEach/);
  assert.match(cash, /optional live straddle/);
  assert.match(cash, /act\('straddleNext'/);
  assert.match(cash, /badge str/);
  assert.match(cash, /straddleMeta/);
  assert.match(css, /\.straddlechoices/);
});

test('table creator must provide a name and is automatically seated as host', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /The person creating the table is the host and takes the first seat/);
  assert.match(cash, /autoClaim = name/);
  assert.match(cash, /config = \{ sb, startChips: chips/);
  assert.match(cash, /host: uid/);
  assert.doesNotMatch(cash, /empty: you only host/);
});

test('critical action controls use the visual viewport and remain sticky on short phones', async () => {
  const css = await text('cash-v3.css');
  const register = await text('src/register-sw.js');
  assert.match(register, /visualViewport\.height/);
  assert.match(register, /--poker-vh/);
  assert.match(css, /height:\s*var\(--poker-vh, 100dvh\)/);
  assert.match(css, /#app > \.bar[\s\S]*max-height:min\(56dvh, 430px\)/);
  assert.match(css, /\.actgrid[\s\S]*position:sticky/);
  assert.match(css, /\.raisebox > \.wide[\s\S]*position:sticky/);
});

test('failed table cleanup cannot create an orphaned replacement table', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /Try again before creating another table/);
  assert.doesNotMatch(cash, /someone else is hosting it\)\. Creating a new one/);
  assert.match(cash, /localStorage\.removeItem\(LAST_TABLE_KEY\)/);
});

test('Stage 4 hand review provides replay, combined filters, and public sharing', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /function replaySnapshots/);
  assert.match(cash, /Action replay/);
  assert.match(cash, /move\('Start',0\)/);
  assert.match(cash, /function historyFilterControls/);
  for (const term of ['Bookmarked only','All-in hands','Showdowns only','Minimum pot','Reset all filters']) assert.match(cash,new RegExp(term));
  assert.match(cash, /function sharePublicHand/);
  assert.match(cash, /Public hand summary copied/);
});

test('public hand sharing excludes local private-card history', async () => {
  const cash = await text('cash.html');
  const start=cash.indexOf('function publicHandText');
  const end=cash.indexOf('async function sharePublicHand',start);
  const body=cash.slice(start,end);
  assert.match(body,/h\.cards/);
  assert.doesNotMatch(body,/localPrivate|privateHistory|PRIVATE_HISTORY_KEY/);
});

test('local private-card history is verified, identity-scoped, capped, clearable, and never written to Firebase', async () => {
  const cash = await text('cash.html');
  assert.match(cash,/pokerV3TestPrivateHistory/);
  assert.match(cash,/E\.holeMatches/);
  assert.match(cash,/table: link\.gid, uid: myUid\(\)/);
  assert.match(cash,/slice\(-200\)/);
  assert.match(cash,/Clear my private-card history on this phone/);
  assert.match(cash,/Your private cards · this phone only/);
  assert.doesNotMatch(cash,/v3\/privateHistory/);
});

test('analytics UI exposes position and street action breakdowns', async () => {
  const cash = await text('cash.html');
  for (const label of ['Button result','Small blind result','Big blind result','Other positions','Preflop actions','Flop actions','Turn actions','River actions']) assert.match(cash,new RegExp(label));
  assert.match(cash,/BB\/hand/);
  assert.match(cash,/streetActionText/);
});

test('Stage 5 provides local settlement payment checkboxes and progress', async () => {
  const cash=await text('cash.html'),css=await text('cash-v3.css');
  assert.match(cash,/pokerV3TestSettlementPayments/);assert.match(cash,/paymentrow/);assert.match(cash,/payments marked paid/);assert.match(cash,/Reset payment checks/);assert.match(css,/\.paymentrow/);
});

test('shared session pause blocks dealing and is visible to every phone', async () => {
  const cash=await text('cash.html');
  assert.match(cash,/Pause session/);assert.match(cash,/Resume session/);assert.match(cash,/Session paused/);assert.match(cash,/!game\.sessionPaused && canControl/);assert.match(cash,/sessionPaused: false/);
});

test('turn sound is optional per phone and invoked only for a new own turn', async () => {
  const cash=await text('cash.html');
  assert.match(cash,/pokerV3TestTurnSound/);assert.match(cash,/Turn sound: /);assert.match(cash,/function playTurnSound/);assert.match(cash,/turnSeat === me/);assert.match(cash,/playTurnSound\(\)/);
});

test('connection UI exposes connecting, live, pending, saved, reconnecting, and rejected states', async () => {
  const cash=await text('cash.html'),css=await text('cash-v3.css');
  for(const state of ['connecting','live','pending','saved','reconnecting','rejected']) assert.match(cash,new RegExp("setSyncStatus\\('"+state));
  assert.match(cash,/writeId === syncUi\.writeId/);assert.match(css,/\.syncstatus\.pending/);assert.match(css,/\.syncstatus\.reconnecting/);assert.match(css,/\.syncstatus\.rejected/);
});


test('Rail Mode is revoked on seating and stop deletes shared private cards atomically', async () => {
  const cash = await text('cash.html');
  const stopStart = cash.indexOf('stopRail(gid) {');
  const stopEnd = cash.indexOf('subscribeRailGrants', stopStart);
  const stopBody = cash.slice(stopStart, stopEnd);
  assert.match(stopBody, /m\.update\(m\.ref\(db\)/);
  assert.match(stopBody, /railRequests/);
  assert.match(stopBody, /railGrants/);
  assert.match(stopBody, /railPrivate/);

  const seatedStart = cash.indexOf('function stopRailForSeatedSpectator');
  const seatedEnd = cash.indexOf('function syncRailPrivate', seatedStart);
  const seatedBody = cash.slice(seatedStart, seatedEnd);
  assert.match(seatedBody, /mySeat\(\) === null/);
  assert.match(seatedBody, /fb\.be\.stopRail\(link\.gid\)/);
  assert.match(cash, /game = snap\.state;\s*stopRailForSeatedSpectator\(\)/);

  const syncStart = cash.indexOf('function syncRailPrivate');
  const syncEnd = cash.indexOf('function railTargetPlayer', syncStart);
  const syncBody = cash.slice(syncStart, syncEnd);
  assert.match(syncBody, /seated\.has\(spectatorUid\)/);
  assert.match(syncBody, /fb\.be\.revokeRail\(link\.gid, spectatorUid\)/);
});


test('Rail spectator subscribes to private cards only after approval and retries cancelled listeners', async () => {
  const cash = await text('cash.html');
  const start = cash.indexOf('function startRail');
  const stop = cash.indexOf('function stopRailForSeatedSpectator', start);
  const body = cash.slice(start, stop);
  assert.match(body, /subscribeMyRailGrant[\s\S]*syncRailPrivateSubscription\(gid\)/);
  assert.match(body, /function syncRailPrivateSubscription/);
  assert.match(body, /if \(!rail\.myGrant/);
  assert.match(body, /value === undefined[\s\S]*setTimeout\(subscribe, 3000\)/);
  const watchBranch = body.slice(body.indexOf('if (watch)'), body.indexOf('} else {'));
  assert.doesNotMatch(watchBranch, /subscribeRailPrivate/);
});

test('large all-in panels scroll internally so the action bar remains reachable', async () => {
  const css = await text('cash-v3.css');
  assert.match(css, /#app > \.allin \{[\s\S]*overflow-y:\s*auto/);
  assert.match(css, /#app > \.seats:not\(\.allin\) \{[\s\S]*flex:\s*0 0 auto/);
});

test('stable V3 pages are not labeled beta', async () => {
  const home = await text('src/home.js');
  const cash = await text('cash.html');
  const point = await text('point.html');
  for (const source of [home, cash, point]) assert.doesNotMatch(source, /Version 3 beta/);
});


test('raise sizing uses a compact non-scrolling safety layout', async () => {
  const cash = await text('cash.html');
  const css = await text('cash-v3.css');
  assert.match(cash, /bar\.classList\.add\('raising'\)/);
  assert.match(css, /\.bar\.raising \.mycards,[\s\S]*display:none/);
  assert.match(css, /\.bar\.raising \.raisebox \{[\s\S]*max-height:none[\s\S]*overflow:visible/);
  assert.match(css, /\.bar\.raising #btnConfirmRaise \{[^}]*min-height:48px/);
  assert.match(css, /\.bar\.raising #btnRaiseAllIn \{[^}]*min-height:44px/);
});


test('key in-hand and between-hand controls stay in the first viewport', async () => {
  const cash = await text('cash.html');
  const css = await text('cash-v3.css');
  assert.match(css, /#app > \.toprow \{[\s\S]*max-height:33dvh/);
  assert.doesNotMatch(cash, /btnStartHandTop/);
  assert.match(cash, /makeDealButton\('btnStartHand', 'wide'\)/);
  assert.match(cash, /bar\.classList\.add\('raising'\)/);
  assert.match(cash, /if \(canRaise\) \{[\s\S]*btnRaise[\s\S]*btnAllIn/);
});

test('connection and turn-alert diagnostics are visible to players', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /id: 'connectionPill'/);
  assert.match(cash, /Test turn alert \(sound \+ vibration\)/);
  assert.match(cash, /navigator\.vibrate\(\[160, 80, 160\]\)/);
});

test('next UTG sees straddle controls above the seat list', async () => {
  const cash = await text('cash.html');
  const top = cash.indexOf("if (d.phase === 'idle') { const straddle = straddleNextControls(d)");
  const seats = cash.indexOf('// ---- seats (compact rows');
  assert.ok(top > 0 && top < seats);
  assert.match(cash, /me === seat \|\| canControl\(\)/);
  const barStart = cash.indexOf('function renderBar');
  const barEnd = cash.indexOf('// Dealt cards, river showdown', barStart);
  assert.doesNotMatch(cash.slice(barStart, barEnd), /straddleNextControls\(d\)/);
});

test('post-hand result is concise and Run-it-twice shows both probabilities', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /Split boards\./);
  assert.doesNotMatch(cash.slice(cash.indexOf('function resultText'), cash.indexOf('function v3CardCode')), /chipsText\(result\.amount\)|boardNames/);
  assert.match(cash, /eqByRun/);
  assert.match(cash, /'B1 ' \+ pctText\(runEq\[0\]\) \+ ' · B2 ' \+ pctText\(runEq\[1\]\)/);
});

test('stale UI lab is removed from navigation and the PWA shell', async () => {
  const home = await text('src/home.js');
  const sw = await text('sw.js');
  assert.doesNotMatch(home, /UI lab|prototype\.html/);
  assert.doesNotMatch(sw, /prototype\.html|src\/app\.js|src\/demo-state\.js/);
});


test('All-in Show reserves rare discoveries and personal jokes for real statistical triggers', async () => {
  const cash = await text('cash.html');
  assert.match(cash, /v\.importance = Math\.min\(100/);
  assert.match(cash, /v\.rare = v\.importance >= 85/);
  assert.match(cash, /pokerV3TestChaosStories/);
  assert.match(cash, /has rivered .* times tonight/);
  assert.match(cash, /lost .* all-ins after leading on the turn/);
  assert.match(cash, /const MILD_INTRO = new Set\(\['AA', 'KK', 'QQ', 'JJ', 'TT', 'AK', 'AKs', 'J5h', 'JTs'\]\)/);
  assert.match(cash, /riverUncertain/);
});


test('seated Rail cleanup and private-card history writes are idempotent', async () => {
  const cash = await text('cash.html');
  const railStart = cash.indexOf('function stopRailForSeatedSpectator');
  const railEnd = cash.indexOf('function syncRailPrivate', railStart);
  const railBody = cash.slice(railStart, railEnd);
  assert.match(railBody, /if \(!hadRail\) return/);
  assert.doesNotMatch(railBody, /rail\.seatCleanup = false/);
  const historyStart = cash.indexOf('function rememberPrivateHand');
  const historyEnd = cash.indexOf('function localPrivateForHand', historyStart);
  const historyBody = cash.slice(historyStart, historyEnd);
  assert.match(historyBody, /existing\.cards\[0\] === record\.cards\[0\]/);
  assert.match(historyBody, /return;/);
});


test('active layout uses spare height and keeps player identity separate from status', async () => {
  const cash = await text('cash.html');
  const css = await text('cash-v3.css');
  assert.match(css, /#app > \.bar \{[\s\S]*flex:\s*1 1 auto/);
  assert.match(css, /\.seat\.tile \.tbot \{ margin-top:3px/);
  assert.match(css, /\.seat:not\(\.tile\) \.who \{ gap:12px/);
  assert.doesNotMatch(cash, /btnStartHandTop/);
  assert.match(cash, /makeDealButton\('btnStartHand', 'wide'\)/);
});

test('evening UI audit keeps decisions visible and queues Deal taps during the show', async () => {
  const cash = await text('cash.html');
  const css = await text('cash-v3.css');
  assert.match(cash, /if \(callNow === 0\) options\.push\(\['ch', 'Check'/);
  assert.match(cash, /else options\.push\(\['cap', 'Call '/);
  assert.match(cash, /function queueDealNext\(\)/);
  assert.match(cash, /ui\.dealQueued === game\.handNo/);
  assert.match(cash, /'Deal after the show'/);
  assert.doesNotMatch(cash, /b\.disabled = true;\s*b\.textContent = busy/);
  assert.match(cash, /'Hand ' \+ d\.handNo \+ ' · blinds '/);
  assert.match(cash, /className: 'potstraddle'/);
  assert.match(css, /orientation:landscape[\s\S]*\.seat\.tile \.tbot \{ display:flex !important/);
  assert.match(css, /v3-idle-table:has\(#lastHands\) \.toprow \{ max-height:none/);
  assert.match(css, /\.mycardtext \.rounds[\s\S]*white-space:nowrap/);
});

test('All-in Show fixes one selected scenic style for the life of a table', async () => {
  const cash = await text('cash.html');
  const css = await text('cash-v3.css');
  assert.match(cash, /const SCENIC_STYLES = E\.SCENIC_STYLES/);
  assert.match(cash, /Surprise me \(random per table\)/);
  assert.match(cash, /sceneStyle: resolvedScenicStyle\(setup\.sceneStyle\)/);
  assert.match(cash, /function tableScenicStyle\(\)/);
  assert.match(cash, /game && SCENIC_STYLES\.includes\(game\.sceneStyle\)/);
  assert.match(cash, /function scenicSelection\(hand\)/);
  assert.match(cash, /TEST_MODE \? new URL\(location\.href\)\.searchParams\.get\('scene'\)/);
  assert.match(cash, /setScenic, get scenic\(\)/);
  assert.match(cash, /function scenicStage\(kind, title, subtitle, duration, cards\)/);
  assert.match(cash, /scenicMoment\(m\)/);
  assert.match(cash, /type: now\.showdown \? 'showreveal' : 'reveal'[\s\S]*cards: now\.cards/);
  assert.match(cash, /case 'reveal':[\s\S]*scenicStage\('reveal'[\s\S]*m\.cards/);
  assert.match(cash, /case 'showreveal':[\s\S]*m\.cards/);
  assert.match(cash, /f\.key === 'J5h'/);
  assert.match(cash, /THE CHESHIRE CAT|Cheshire Cat/);
  assert.match(cash, /cx-intro, \.cx-suspense, \.cx-stamp, \.cx-scene/);
  assert.doesNotMatch(cash, /act\('scenic|send\('scenic|type:\s*'scenic/);
  for (const family of ['scene-casino','scene-comic','scene-underground','scene-wonderland','scene-arcana','scene-clockwork','scene-grimoire','scene-dystopia']) assert.match(css,new RegExp('\\.'+family));
  assert.match(css, /creator-cat/);
  assert.doesNotMatch(cash, /scenicStage\('card', m\.street/);
  assert.match(cash, /case 'card': scenicBeat/);
  assert.match(cash, /CX\.river\(\{ text: PokerOdds\.cardName\(c\)/);
  assert.match(cash, /function riverMs\(lvl, cat, notAllIn\)/);
  assert.match(css, /prefers-reduced-motion:reduce[\s\S]*\.cx-scene/);
});

test('fixed scenic style skins the ordinary table without changing action safety hierarchy', async () => {
  const cash=await text('cash.html'),css=await text('cash-v3.css');
  assert.match(cash,/function applyTableTheme\(\)/);
  assert.match(cash,/document\.body\.classList\.add\('table-themed', 'table-style-' \+ style, 'table-intensity-' \+ intensity\)/);
  assert.match(cash,/function clearTableTheme\(\)/);
  assert.match(cash,/function visualTableStyle\(\)/);
  for(const style of ['casino','comic','underground','wonderland','arcana','clockwork','grimoire','dystopia']) assert.match(css,new RegExp('body\\.table-style-'+style));
  assert.match(css,/body\.table-themed \.toprow/);
  assert.match(css,/body\.table-themed \.pc\.back/);
  assert.match(css,/body\.table-themed #btnFold[\s\S]*rgba\(168,56,53/);
  assert.match(css,/body\.table-themed #btnCheck,body\.table-themed #btnCall[\s\S]*#e5eee9/);
  assert.match(css,/prefers-reduced-motion:reduce[\s\S]*body\.table-themed/);
});


test('table style starts at Mild and scales with local intensity', async()=>{
  const cash=await text('cash.html'),css=await text('cash-v3.css');
  assert.match(cash,/!game\.dealt \|\| !\(game\.chaos > 0\)/);
  assert.match(cash,/table-intensity-' \+ intensity/);
  assert.match(cash,/Math\.max\(0, Math\.min\(3, chaosPick\(\)\)\)/);
  assert.match(css,/body\.table-intensity-0[\s\S]*animation:none/);
  assert.match(css,/body\.table-intensity-1 \.toprow::before[\s\S]*opacity:\.22/);
  assert.match(css,/body\.table-intensity-2 \.toprow::before[\s\S]*opacity:\.4/);
  assert.match(css,/body\.table-intensity-3 \.toprow::before[\s\S]*opacity:\.58/);
  assert.match(css,/prefers-reduced-motion:reduce[\s\S]*table-intensity-3/);
});

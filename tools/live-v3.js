#!/usr/bin/env node
// Real-table test for V3: every player is a separate headless phone (own browser profile = own anonymous Firebase user,
// own screen size) on the LIVE v3 site with the REAL Firebase database and the real service worker. Players play random
// legal moves through the buttons. After every step it checks, on every phone:
//   all phones agree (hand, phase, whose turn, chips); chips are never created or lost; no page errors, console errors or
//   refused/"could not" toasts; nobody stuck; no sideways scrolling; on your turn every action button is fully on screen
//   without scrolling and at least 44x44 px; the active hand fits one screen; refused (ignored) events in the log.
// Dealt mode also: only the dealer holds the deck; each player sees exactly their own cards; nobody sees other cards during
// betting; cards never change during a hand. Options: Run it twice votes, straddles, chaos levels, Rail Mode spectator who
// later takes a seat (access must end). At the end the host finishes and closes the table and the script checks the
// table and its code are gone from the database.
// Usage: MODE=cash|dealt PLAYERS=6 HANDS=15 SIZES=360x640,393x852 CHAOS=0..4 RIT=1 STRADDLE=1 RAIL=1 ALLIN=0.1 SEED=1
//        LOCAL=1 serves the local v3 files on the live address (to test before uploading). OUT=/tmp/live-v3/<name>
const { chromium } = require('/tmp/pw/node_modules/playwright-core');
const fs = require('fs'), path = require('path');
const SITE = 'https://giacomosainaghi80-svg.github.io/Poker-/v3/';
const DB = 'https://poker-5b4a1-default-rtdb.europe-west1.firebasedatabase.app';
const DIR = path.join(__dirname, '..', 'v3');
const MODE = process.env.MODE || 'cash', DEALT = MODE === 'dealt';
const N = Math.max(2, Math.min(9, +(process.env.PLAYERS || 4))), HANDS = +(process.env.HANDS || 12);
const SIZES = (process.env.SIZES || '390x844').split(',').map(s => s.split('x').map(Number));
const CHAOS = process.env.CHAOS || '0', RIT = process.env.RIT !== '0', STRADDLE = process.env.STRADDLE === '1', RAIL = process.env.RAIL === '1' && DEALT;
const ALLIN = +(process.env.ALLIN || 0.06), MAX_MIN = +(process.env.MAX_MIN || 25);
const NAME = process.env.NAME || (MODE + '-' + N + 'p');
const OUT = process.env.OUT || '/tmp/live-v3/' + NAME;
let seed = +(process.env.SEED || 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const problems = [], counts = { hands: 0, showdowns: 0, folds: 0, raises: 0, allins: 0, shows: 0, mucks: 0, rebuys: 0, straddles: 0, ritOffers: 0, ritYes: 0, ritNo: 0, twoBoards: 0, turns: 0, fits: 0, steps: 0 };
const worst = { overPx: 0, smallBtn: null, needScroll: 0 };
const note = m => { if (problems.filter(p => p === m).length < 2 && problems.length < 80) { problems.push(m); console.log('PROBLEM ' + m); } };
const apiKey = (() => { const m = /apiKey: *['"]([^'"]+)/.exec(fs.readFileSync(path.join(DIR, 'cash.html'), 'utf8')); return m && m[1]; })();

function initScript() {
  window.confirm = () => true; window.alert = () => {};
  if (window.__toastPass) document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#toast{pointer-events:none!important;opacity:.35!important}'; document.head.append(st); });
  window.__toasts = []; window.__cardChanges = []; const seen = {};
  window.__sends = []; const wrapSend = setInterval(() => { if (typeof conn !== 'undefined' && conn && conn.send && !conn.__wrapped) { const o = conn.send.bind(conn); conn.send = (type, f) => { const r = o(type, f); window.__sends.push(type + (r && r.error ? ' ERROR ' + r.error : ' ok')); if (r && r.promise) r.promise.catch(e => window.__sends.push(type + ' DB-REFUSED ' + e.message)); return r; }; conn.__wrapped = true; } }, 200);
  setInterval(() => {
    if (typeof game === 'undefined' || !game) return;
    const hn = game.hand ? game.hand.no : game.handNo, mem = seen[hn] || (seen[hn] = {});
    const put = (k, v) => { if (v === null || v === undefined) return; if (mem[k] !== undefined && mem[k] !== v && window.__cardChanges.length < 20) window.__cardChanges.push(hn + ' ' + k + ': ' + mem[k] + ' -> ' + v); mem[k] = v; };
    document.querySelectorAll('[data-seat]').forEach(row => { const kind = (row.getAttribute('class') || 'x').split(' ')[0], hole = row.querySelector('.aicards, .hole') || row; [...hole.querySelectorAll('.pc')].slice(0, 2).forEach((c, i) => put(kind + row.getAttribute('data-seat') + ':' + i, c.getAttribute('data-card'))); });
    document.querySelectorAll('#myCards .pc').forEach((c, i) => put('mine:' + i, c.getAttribute('data-card')));
  }, 80);
  new MutationObserver(() => { const t = document.getElementById('toast'); if (t && !t.classList.contains('hidden') && t.textContent && window.__toasts[window.__toasts.length - 1] !== t.textContent) window.__toasts.push(t.textContent); })
    .observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
}

const serveLocal = r => { const u = new URL(r.request().url()); const rel = decodeURIComponent(u.pathname.replace(/^\/Poker-\/v3\//, '')) || 'index.html'; const f = path.join(DIR, rel);
  if (!f.startsWith(DIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.continue();
  const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }[path.extname(f)] || 'application/octet-stream';
  return r.fulfill({ contentType: type, body: fs.readFileSync(f), headers: { 'cache-control': 'no-cache' } }); };

async function phone(browser, label, url, size) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: process.env.LOCAL ? 'block' : 'allow' });   // LOCAL: the browser's own update check would fetch the real live sw.js and reload the page
  if (process.env.LOCAL) await ctx.route(SITE + '**', serveLocal);
  if (process.env.TOAST_PASS === '1') await ctx.addInitScript(() => { window.__toastPass = true; });
  await ctx.addInitScript(initScript);
  if (process.env.RITSKIP) await ctx.addInitScript(() => { setInterval(() => { const b = document.getElementById('btnSkipRunTwice'); if (b && !b.__done) { b.__done = 1; window.__ritSkips = (window.__ritSkips || 0) + 1; b.click(); } }, 300); });
  const page = await ctx.newPage();
  page.__label = label; page.__size = size.join('x');
  if (process.env.NAVLOG) { const t0n = Date.now(); page.on('framenavigated', f => { if (f === page.mainFrame()) console.log('NAV ' + label + ' +' + ((Date.now() - t0n) / 1000).toFixed(1) + 's ' + f.url().replace(/^https:\/\/[^/]+/, '').slice(0, 110)); }); page.on('console', m => { if (/service worker|reload|update/i.test(m.text())) console.log('CONSOLE ' + label + ': ' + m.text().slice(0, 140)); }); }
  page.on('pageerror', e => note(label + ' page error: ' + e.message));
  page.on('crash', () => note(label + ' PAGE CRASH'));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_ABORTED|net::ERR_FAILED.*gstatic/i.test(m.text())) note(label + ' console error: ' + m.text().slice(0, 160)); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return page;
}

const snapshot = p => p.evaluate(() => {
  if (typeof game === 'undefined' || !game) return null;
  const d = PokerEngine.describe(game), me = mySeat();
  const inView = r => r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1;
  const acts = [...document.querySelectorAll('#actGrid button, #btnShow, #btnMuck, #btnRunTwice, #btnRunOnce, #btnOfferRunTwice')].filter(b => b.offsetParent !== null);
  const off = acts.filter(b => !inView(b.getBoundingClientRect())).map(b => b.id || b.textContent.trim().slice(0, 14));
  const small = acts.map(b => b.getBoundingClientRect()).filter(r => r.width < 44 || r.height < 44).map(r => Math.round(r.width) + 'x' + Math.round(r.height));
  const mine = [...document.querySelectorAll('#myCards .pc[data-card]')].map(e => +e.dataset.card);
  const myCardsEl = document.getElementById('myCards');
  const railCards = [...document.querySelectorAll('#railWatchCard .pc[data-card]')].map(e => +e.dataset.card);
  const ignored = (typeof conn !== 'undefined' && conn && conn.snapshot) ? conn.snapshot().ignored.map(x => x.error) : [];
  return {
    me, phase: d.phase, handNo: d.handNo, toAct: d.toAct, street: d.street, ended: !!game.ended,
    chips: game.players.map(p => p.chips), total: PokerEngine.chipsTotal(game),
    buyIns: game.players.reduce((a, p) => a + (p.buyIn || 0), 0) - game.players.reduce((a, p) => a + (p.cashOut || 0) + (p.paidOut || 0), 0),
    sideScroll: document.documentElement.scrollWidth > innerWidth + 1,
    pageTaller: Math.max(0, document.documentElement.scrollHeight - innerHeight), scrollY: Math.round(scrollY),
    off, small, nActs: acts.length,
    myCardsOff: !!(myCardsEl && myCardsEl.offsetParent !== null && !inView(myCardsEl.getBoundingClientRect())),
    deck: !!localStorage.getItem('pokerV3Deck'), mine, railCards, others: document.querySelectorAll('.seat .pc[data-card]').length,
    toasts: window.__toasts.splice(0), ignored, boards: game.hand && game.hand.boards ? game.hand.boards.length : (game.lastResult && game.lastResult.boards ? game.lastResult.boards.length : 0),
    rail: typeof rail !== 'undefined' ? { grant: rail.myGrant || null, req: rail.myRequest || null, grants: Object.keys(rail.grants || {}).length } : null,
    uid: typeof myUid === 'function' ? myUid() : null,
  };
});
async function click(p, sel) { if (sel !== '#show-result-button') { const ov = await p.$('#show-result-button'); if (ov && await ov.isVisible().catch(() => false)) { await ov.click({ timeout: 2500, force: true }).catch(() => {}); await sleep(200); } } const e = await p.$(sel); if (!e) return false; if (!(await e.isVisible().catch(() => false))) return false; p.__clickErr = null; await e.click({ timeout: 2500 }).catch(() => e.click({ timeout: 2500, force: true })).catch(err => { p.__clickErr = sel + ': ' + err.message.split('\n').filter(l => /intercept|outside|detached|disabled|Timeout|not stable/i.test(l)).slice(0, 3).join(' / '); }); return true; }
async function clickText(p, scope, re) { const bs = await p.$$(scope + ' button'); for (const b of bs) { const t = (await b.textContent().catch(() => '')) || ''; if (re.test(t) && !(await b.isDisabled().catch(() => true))) { await b.click({ timeout: 4000 }).catch(() => {}); return true; } } return false; }

async function anonToken() {
  const j = await (await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + apiKey, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }) })).json();
  return j.idToken;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/shared/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome', args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-zygote'] });
  const t0 = Date.now();
  const names = ['Hal', 'Ann', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus', 'Ivy'].slice(0, N);
  const sizeOf = i => SIZES[i % SIZES.length];
  let shots = 0; const shotAt = new Set();
  const shot = async (p, tag) => { if (shotAt.has(tag) || shots > 40) return; shotAt.add(tag); shots++; await sleep(150); await p.screenshot({ path: OUT + '/' + String(shots).padStart(2, '0') + '-' + tag + '-' + p.__size + '.png' }).catch(() => {}); };

  // ---- host creates the table
  const host = await phone(browser, names[0] + '@' + sizeOf(0).join('x'), SITE + 'cash.html' + (DEALT ? '?mode=dealt' : '') + (DEALT ? '&' : '?') + 'v=lv3' + Date.now(), sizeOf(0));
  await host.waitForSelector('#inHostName', { timeout: 30000 });
  await host.fill('#inHostName', names[0]);
  const opened = await host.$('#moreOptions'); if (opened) await host.evaluate(() => { const d = document.getElementById('moreOptions'); if (d && d.tagName === 'DETAILS') d.open = true; });
  const setBox = async (id, on) => { const cb = await host.$('#' + id); if (!cb) { if (on) note('setup option #' + id + ' not found'); return; } if ((await cb.isChecked()) !== on) { await cb.evaluate(e => e.scrollIntoView({ block: 'center' })); await cb.click(); } };
  if (DEALT) { await setBox('inRunTwice', RIT); const cs = await host.$('#inChaos'); if (cs) await host.selectOption('#inChaos', CHAOS); else if (CHAOS !== '0') note('#inChaos not found'); if (process.env.STYLE) { await host.waitForSelector('#inSceneStyle', { timeout: 5000 }).catch(() => {}); const ss = await host.$('#inSceneStyle'); if (ss) await host.selectOption('#inSceneStyle', process.env.STYLE); else note('#inSceneStyle not found'); } }
  await setBox('inStraddle', STRADDLE);
  await shot(host, 'setup');
  await host.click('#btnStartGame');
  await host.waitForSelector('#joinLink', { timeout: 30000 });
  const join = (await host.textContent('#joinLink')).trim();
  const code = (/#t=([A-Z]+)/.exec(join) || [])[1];
  console.log(new Date().toISOString().slice(11, 19) + ' table ' + code + ' ' + MODE + ' ' + N + 'p sizes ' + SIZES.map(s => s.join('x')).join(','));
  const gid = await host.evaluate(() => link && link.gid);
  const ps = [host];

  // ---- rail spectator opens the watch link before anyone sits (it will ask Ann)
  let spect = null;
  if (RAIL) {
    const watch = (await host.evaluate(() => { const e = document.getElementById('watchLink'); return e ? e.textContent.trim() : null; })) || (SITE + 'cash.html?mode=dealt#watch=' + gid);
    spect = await phone(browser, 'Spectator@' + sizeOf(N).join('x'), watch, sizeOf(N));
  }

  // ---- players join from the join link (first visit: service worker installs while they choose a seat)
  for (let i = 1; i < N; i++) {
    const p = await phone(browser, names[i] + '@' + sizeOf(i).join('x'), join, sizeOf(i));
    try {
      await p.waitForSelector('#seatMap button[data-seat]', { timeout: 30000 });
      if (i === 1) await shot(p, 'take-seat');
      const free = await p.$$eval('#seatMap button[data-seat]', bs => bs.map(b => b.dataset.seat));
      await p.click('#seatMap button[data-seat="' + free[Math.floor(rnd() * free.length)] + '"]', { timeout: 10000 });
      await p.fill('#dlgName', names[i], { timeout: 10000 }); await p.click('#dlgOk', { timeout: 10000 });
      await host.waitForFunction(n => game && game.players.filter(x => x.status !== 'empty').length >= n, i + 1, { timeout: 30000 });
    } catch (e) { note(names[i] + ' could not take a seat: ' + e.message.split('\n')[0]); await p.screenshot({ path: OUT + '/seat-fail-' + names[i] + '.png' }).catch(() => {}); }
    ps.push(p);
  }
  // after everyone sat: reload one player (checks coming back to the table), it must keep its seat
  if (process.env.RELOAD === '1' && N > 2) { await ps[2].reload({ waitUntil: 'domcontentloaded' }); await ps[2].waitForFunction(() => typeof game !== 'undefined' && game && mySeat() !== null, null, { timeout: 30000 }).catch(() => note(names[2] + ' lost the seat after a reload')); }

  // ---- rail request and approval
  let railTarget = 1, railState = RAIL ? 'ask' : 'off', railSeatedAt = 0, railChecked = 0;
  if (RAIL) {
    await spect.waitForSelector('#railWatchCard', { timeout: 30000 }).catch(() => note('Rail card not shown to the spectator'));
    if (await clickText(spect, '#railWatchCard', new RegExp('Ask ' + names[railTarget]))) {
      await ps[railTarget].waitForSelector('#railPlayerCard', { timeout: 30000 }).catch(() => note('Rail request not shown to ' + names[railTarget]));
      await shot(ps[railTarget], 'rail-request');
      if (await clickText(ps[railTarget], '#railPlayerCard', /Allow/)) railState = 'granted'; else note('could not allow Rail Mode');
      await spect.waitForFunction(() => rail && rail.myGrant, null, { timeout: 20000 }).catch(() => note('spectator never got the Rail grant'));
    } else note('spectator could not ask ' + names[railTarget]);
  }

  // ---- play
  let lastProgress = Date.now(), lastKey = '', idleSince = 0;
  while (Date.now() - t0 < MAX_MIN * 60 * 1000) {
    counts.steps++;
    await sleep(150);
    const snaps = await Promise.all(ps.map(p => snapshot(p).catch(() => null)));
    const s0 = snaps[0];
    if (!s0) continue;
    const settled = snaps.every(s => s && s.handNo === s0.handNo && s.phase === s0.phase && s.toAct === s0.toAct && JSON.stringify(s.chips) === JSON.stringify(s0.chips));
    snaps.forEach((s, i) => {
      if (!s) return;
      const who = ps[i].__label;
      s.toasts.filter(t => /not allowed|not saved|could not|error|refused|rejected|failed/i.test(t)).forEach(t => note(who + ' toast: ' + t));
      if (s.sideScroll) note(who + ': page scrolls sideways (' + s.phase + ')');
      if (s.total !== s.buyIns && settled) note('chips not conserved on ' + who + ': ' + s.total + ' vs ' + s.buyIns);
      if (DEALT && i > 0 && s.deck && i !== 0) note(who + ' holds a deck');
    });
    if (spect) {
      const ss = await snapshot(spect).catch(() => null);
      if (ss) { ss.toasts.filter(t => /not allowed|could not|error|refused/i.test(t)).forEach(t => note('Spectator toast: ' + t)); if (ss.sideScroll) note('Spectator: page scrolls sideways'); }
      if (ss && railState === 'granted' && s0.phase === 'betting' && snaps[railTarget] && settled) {
        const dk = JSON.parse(await host.evaluate(() => localStorage.getItem('pokerV3Deck')).catch(() => 'null') || 'null');
        const real = dk && dk.hole && dk.hole[snaps[railTarget].me];
        counts.railLooks = (counts.railLooks || 0) + 1;
        if (!ss.railCards.length) { if (Date.now() - (worst.railEmptySince || (worst.railEmptySince = Date.now())) > 15000 && !worst.railEmptyNoted) { worst.railEmptyNoted = 1; note('Rail spectator sees no cards for 15 s during betting'); await shot(spect, 'rail-no-cards'); } }
        else { worst.railEmptySince = 0; railChecked++; }
        for (const [k, s] of snaps.entries()) if (k !== railTarget && s && ss.railCards.length && real && JSON.stringify(ss.railCards.slice().sort()) === JSON.stringify((s.mine || []).slice().sort()) && s.mine.length) note('Rail spectator sees ' + names[k] + ' cards');
        if (real && ss.railCards.length && JSON.stringify(ss.railCards.slice().sort()) !== JSON.stringify(real.slice().sort())) note('Rail spectator sees ' + ss.railCards + ' but ' + names[railTarget] + ' was dealt ' + real);
        if (railChecked === 1) await shot(spect, 'rail-watching');
      }
      if (ss && railState === 'seated' && (ss.rail && (ss.rail.grant || ss.railCards.length))) { if (Date.now() - railSeatedAt > 8000) note('Rail access still active after the spectator took a seat'); }
    }
    if (DEALT && s0.phase === 'betting' && settled) {
      const deck = JSON.parse(await host.evaluate(() => localStorage.getItem('pokerV3Deck')).catch(() => 'null') || 'null');
      for (const [i, s] of snaps.entries()) {
        if (s && s.mine.length === 2 && deck && deck.hole && deck.hole[s.me] && JSON.stringify(deck.hole[s.me].slice().sort()) !== JSON.stringify(s.mine.slice().sort())) note(ps[i].__label + ' sees cards that were not dealt to them');
        if (s && s.others) note(ps[i].__label + ' sees other players\' cards during betting');
      }
    }
    const key = s0.handNo + ':' + s0.phase + ':' + s0.street + ':' + s0.toAct + ':' + s0.chips.join(',');
    if (key !== lastKey) { lastKey = key; lastProgress = Date.now(); }
    if (Date.now() - lastProgress > 45000) { note('stuck for 45 s at ' + key); await Promise.all(ps.map((p, i) => p.screenshot({ path: OUT + '/stuck-' + names[i] + '.png' }).catch(() => {}))); lastProgress = Date.now(); }
    if (!settled) continue;

    // rail spectator takes a seat after a few hands
    if (RAIL && railState === 'granted' && s0.phase === 'idle' && s0.handNo >= Math.min(4, HANDS - 2) && N < 9) {
      await spect.goto(join, { waitUntil: 'domcontentloaded' });
      try {
        await spect.waitForSelector('#seatMap button[data-seat]', { timeout: 30000 });
        await spect.click('#seatMap button[data-seat]'); await spect.fill('#dlgName', 'Rex'); await spect.click('#dlgOk');
        railState = 'seated'; railSeatedAt = Date.now(); ps.push(spect); names.push('Rex'); spect.__label = 'Rex(ex-spectator)@' + spect.__size;
        await host.waitForFunction(n => game.players.filter(x => x.status !== 'empty').length >= n, N + 1, { timeout: 30000 });
        await sleep(9000);
        const ss = await snapshot(spect);
        if (ss.rail && ss.rail.grant) note('Rail grant still present after the spectator took a seat');
        const tgt = await ps[railTarget].evaluate(() => Object.keys(rail.grants || {}).length);
        if (tgt) note(names[railTarget] + ' still shares cards with a seated player');
        const token = await anonToken();
        const r = await fetch(DB + '/v3/railPrivate/' + gid + '/' + ss.uid + '.json?auth=' + token); if (r.status === 200 && (await r.text()) !== 'null') note('railPrivate readable by an outsider');
      } catch (e) { note('spectator could not take a seat: ' + e.message.split('\n')[0]); railState = 'failed'; }
      spect = null;
      continue;
    }

    if (s0.phase === 'idle') {
      if (!idleSince) idleSince = Date.now();
      for (const p of ps) if (await p.$('#show-result-button')) { await shot(p, 'allin-show'); await click(p, '#show-result-button'); counts.showsClosed = (counts.showsClosed || 0) + 1; }
      for (let i = 0; i < ps.length; i++) if (snaps[i] && snaps[i].chips[snaps[i].me] === 0 && await click(ps[i], '#btnRebuy')) { counts.rebuys++; await sleep(400); const ch = await ps[i].$('#dlgOk'); if (ch) await ch.click().catch(() => {}); }
      if (counts.hands >= HANDS) break;
      if (STRADDLE && rnd() < 0.5) for (const p of ps) { if (await p.$('#straddleNext')) { const bs = await p.$$('#straddleNext .straddlechoices button:not([disabled])'); if (bs.length) { await bs[Math.floor(rnd() * bs.length)].click().catch(() => {}); counts.straddles++; await shot(p, 'straddle-chosen'); await sleep(600); } break; } }
      if (s0.handNo > 0 && s0.handNo % 5 === 0) await shot(ps[s0.handNo % ps.length], 'between-hands-h' + s0.handNo);
      if (await click(host, '#btnStartHand')) {
        const before = s0.handNo; await sleep(DEALT ? 1500 : 1200);
        let now = await host.evaluate(() => game.handNo).catch(() => before);
        // "Deal after the show / Deal now (queued)" waits for the all-in show, at most 27 s (Acid); only then is it a bug
        for (let w = 0; now === before && w < 30; w++) { const queued = await host.evaluate(() => { const b = document.getElementById('btnStartHand'); return !!(b && /queued|after the show/i.test(b.textContent)); }).catch(() => false); if (!queued) break; await sleep(1000); now = await host.evaluate(() => game.handNo).catch(() => before); }
        if (now === before) { const why = await host.evaluate(() => { const pr = game.dealt && typeof DL !== 'undefined' ? DL.prepare(game) : null; const r = PokerEngine.apply(game, Object.assign({ type: 'startHand', by: myUid(), t: Date.now() }, pr ? { json: pr.json } : {})); const sn = conn.snapshot(); window.__dbg = { players: game.players.filter(x => x.status !== 'empty').map(x => x.name + ':' + x.status + ':' + x.chips + (x.sitOut ? ':out' : '') + (x.waiting ? ':wait' : '')), paused: !!(game.paused || game.session && game.session.paused), ignoredLast: sn.ignored.slice(-3).map(x => x.error), sends: (window.__sends || []).slice(-4) }; const b = document.getElementById('btnStartHand'); return 'engine: ' + (r.error || 'ok') + ' | sync: ' + ((document.getElementById('syncStatus') || {}).textContent || '') + ' | button: ' + (b ? (b.disabled ? 'disabled ' : 'enabled ') + b.textContent : 'none') + ' | nextStraddle: ' + JSON.stringify(game.nextStraddle || null) + ' | ' + JSON.stringify(window.__dbg); }).catch(e => e.message); note('Deal tapped but no hand started: ' + why + ' | click: ' + host.__clickErr); await host.screenshot({ path: OUT + '/deal-no-effect.png' }); }
        else { counts.hands++; idleSince = 0; }
      }
      else if (Date.now() - idleSince > 40000) { note('Deal button missing for 40 s between hands'); idleSince = Date.now(); await host.screenshot({ path: OUT + '/no-deal-button.png' }); }
      continue;
    }
    if (s0.phase === 'showdown' && !DEALT) {
      await shot(host, 'showdown-pick');
      const pots = await host.$$eval('.pick', bs => [...new Set(bs.map(b => b.dataset.pot))]);
      for (const pot of pots) { if (await host.$('.pick.on[data-pot="' + pot + '"]')) continue; const choices = await host.$$('.pick[data-pot="' + pot + '"]'); if (choices.length) await choices[Math.floor(rnd() * choices.length)].click().catch(() => {}); }
      if (await click(host, '#btnConfirmWinners')) counts.showdowns++;
      continue;
    }
    // run it twice: offer and votes
    let acted = false;
    for (let i = 0; i < ps.length && !acted; i++) {
      if (await click(ps[i], '#btnOfferRunTwice')) { if (rnd() < 0.7) { counts.ritOffers++; await shot(ps[i], 'rit-offer'); acted = true; } }
    }
    for (let i = 0; i < ps.length && !acted; i++) {
      if (await ps[i].$('#btnRunTwice')) {
        const sn = snaps[i]; if (sn) { if (sn.off.length) note(ps[i].__label + ': vote buttons off screen ' + sn.off.join(',')); }
        await shot(ps[i], 'rit-vote');
        if (rnd() < 0.8) { await click(ps[i], '#btnRunTwice'); counts.ritYes++; } else { await click(ps[i], '#btnRunOnce'); counts.ritNo++; }
        acted = true;
      }
    }
    if (s0.boards === 2) { counts.twoBoards++; await shot(host, 'two-boards'); }
    for (let i = 0; i < ps.length && !acted; i++) {
      if (await ps[i].$('#btnShow')) {
        await shot(ps[i], 'show-or-muck');
        if (rnd() < 0.75 || !(await ps[i].$('#btnMuck'))) { await click(ps[i], '#btnShow'); counts.shows++; } else { await click(ps[i], '#btnMuck'); counts.mucks++; }
        acted = true;
      }
    }
    if (acted) continue;
    if (s0.phase !== 'betting') continue;
    const i = snaps.findIndex(s => s && s.me === s0.toAct);
    if (i < 0) continue;
    const p = ps[i], sn = snaps[i];
    if (await p.$('#v3ShowRoot .show-overlay')) note(p.__label + ': All-in show covers the screen on its turn');
    await sleep(700);                                            // the 600 ms tap guard after the turn arrives
    const sv = await snapshot(p);
    counts.turns++;
    if (sv.off.length) note(p.__label + ': action buttons off screen on its turn: ' + sv.off.join(',') + ' (' + sv.street + ')');
    else counts.fits++;
    if (sv.small.length) worst.smallBtn = p.__label + ' ' + sv.small[0];
    if (sv.pageTaller > 2) { worst.needScroll++; worst.overPx = Math.max(worst.overPx, sv.pageTaller); if (sv.pageTaller > worst.lastShot + 40 || !worst.lastShot) { worst.lastShot = sv.pageTaller; await shot(p, 'turn-page-taller-' + sv.pageTaller); } }
    if (sv.myCardsOff) note(p.__label + ': own cards off screen on its turn');
    await shot(p, 'your-turn-' + (sv.street || 'pre'));
    if (DEALT && rnd() < 0.25 && await p.$('#myCardRow')) { await click(p, '#myCardRow'); await sleep(150); }
    if(await p.$('#btnRaiseBack'))await click(p,'#btnRaiseBack');
    await p.waitForFunction(()=>{const g=document.getElementById('actGrid');return !g||!g.classList.contains('guard');},null,{timeout:1800}).catch(()=>{});
    const r = rnd();
    if (r < 0.12 && await p.$('#btnFold') && !(await p.$('#btnCheck'))) { await click(p, '#btnFold'); counts.folds++; }
    else if (r < 0.26 && await p.$('#btnRaise')) {
      await click(p, '#btnRaise'); await sleep(200);
      const pre = await p.$$('.presets button');
      if (pre.length) await pre[Math.floor(rnd() * pre.length)].click().catch(() => {});
      await shot(p, 'raise-panel');
      const cr = await snapshot(p); if (cr.off.length) note(p.__label + ': raise panel buttons off screen: ' + cr.off.join(','));
      if (await click(p, '#btnConfirmRaise')) counts.raises++; else await click(p, '#btnRaiseBack');
    } else if (r < 0.26 + ALLIN) {
      if (await click(p, '#btnAllIn')) counts.allins++;
      else if (await p.$('#btnRaise')) { await click(p, '#btnRaise'); await sleep(200); if (await click(p, '#btnRaiseAllIn')) counts.allins++; else await click(p, '#btnRaiseBack'); }
      await sleep(300); const ok = await p.$('#dlgOk'); if (ok && await ok.isVisible()) await ok.click().catch(() => {});
    }
    else if (!(await click(p, '#btnCheck'))) { await click(p, '#btnCall'); await sleep(250); const ok = await p.$('#dlgOk'); if (ok && await ok.isVisible()) await ok.click().catch(() => {}); }
  }
  if (Date.now() - t0 >= MAX_MIN * 60 * 1000) note('time limit reached after ' + counts.hands + ' hands');

  // ---- finish, final screen everywhere, close, database clean
  await sleep(1500);
  const ignored = (await snapshot(host).catch(() => ({ ignored: [] }))).ignored;
  ignored.forEach(e => note('refused event in the log: ' + e));
  await host.waitForSelector('#btnFinish', { timeout: 30000 }).catch(() => note('Finish button did not appear'));
  await click(host, '#btnFinish'); await sleep(500); const ok = await host.$('#dlgOk'); if (ok && await ok.isVisible()) await ok.click().catch(() => {});
  try { await Promise.all(ps.map(p => p.waitForSelector('#finalCard', { timeout: 20000 }))); await shot(ps[ps.length - 1], 'final'); } catch (e) { note('final screen did not appear on every phone'); }
  counts.ritSkips = 0; for (const p of ps) counts.ritSkips += await p.evaluate(() => window.__ritSkips || 0).catch(() => 0);
  const settlement = await host.evaluate(() => (document.getElementById('settlement') || {}).textContent || '').catch(() => '');
  for (const p of ps) { const ch = await p.evaluate(() => window.__cardChanges || []).catch(() => []); ch.forEach(c => note(p.__label + ' card changed during hand ' + c)); }
  await sleep(17000);                                           // the host deletes the table 15 s after the finish
  const token = await anonToken();
  const tb = await (await fetch(DB + '/v3/tables/' + gid + '/meta.json?auth=' + token)).text();
  const rm = await (await fetch(DB + '/v3/rooms/' + code + '.json?auth=' + token)).text();
  if (tb !== 'null') note('table still in the database after closing: ' + tb.slice(0, 80));
  if (rm !== 'null') note('table code still in the database after closing');
  console.log(JSON.stringify({ name: NAME, mode: MODE, players: N, sizes: SIZES.map(s => s.join('x')), chaos: CHAOS, rit: RIT, straddle: STRADDLE, rail: RAIL ? railState + ' (checked ' + railChecked + ' times)' : 'off', minutes: +((Date.now() - t0) / 60000).toFixed(1), counts, worst, problems, settlement: settlement.slice(0, 160), screenshots: OUT }, null, 1));
  await browser.close();
  process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error('LIVE-V3 CRASHED', e.stack || e.message); process.exit(2); });

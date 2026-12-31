#!/usr/bin/env node
// Soak test: plays many hands in real headless Chrome, every player on their own "phone", with random but legal play,
// against an in-memory database in this script (Firebase is never touched). After every step it checks:
//   every phone shows the same chips; chips are never created or lost; nobody is stuck; no page errors or "Not allowed" toasts;
//   no sideways scrolling; the bet buttons are on screen. Dealt mode also checks: only the host holds the deck, each player
//   sees exactly their own dealt cards, nobody sees another player's cards before the showdown.
// Usage: MODE=cash|dealt PLAYERS=4 HANDS=40 VW=390 VH=844 SEED=1 STUCK_MS=35000 node tools/soak.js      Screenshots go to /tmp/soak-<mode>.
const { chromium } = require('/tmp/pw/node_modules/playwright-core');
const fs = require('fs'), path = require('path');
const VER = process.env.V || '2';                                     // V=3: test the v3 folder (its own files and storage keys)
const DIR = path.join(__dirname, '..', 'v' + VER);
const html = fs.readFileSync(path.join(DIR, 'cash.html'), 'utf8');
const serve = r => { const u = new URL(r.request().url()), rel = u.pathname.replace(/^.*\/v\d\//, ''), f = path.join(DIR, rel);
  if (rel.endsWith('.html') || !rel || !fs.existsSync(f)) return r.fulfill({ contentType: 'text/html', body: html });
  const type = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }[path.extname(f)] || 'application/octet-stream';
  return r.fulfill({ contentType: type, body: fs.readFileSync(f) }); };
const MODE = process.env.MODE || 'cash', DEALT = MODE === 'dealt';
const N = +(process.env.PLAYERS || 4), HANDS = +(process.env.HANDS || 40);
const VW = +(process.env.VW || 390), VH = +(process.env.VH || 844);
const CHAOS = process.env.CHAOS || '', ALLIN = +(process.env.ALLIN || 0.03);   // CHAOS=1..4 (dealt), ALLIN = share of turns that go all-in
const STUCK_MS = +(process.env.STUCK_MS || 20000);
const OUT = process.env.OUT || '/tmp/soak-' + MODE + '-' + VW;
const BASE = 'https://example.test/Poker-/v' + VER + '/cash.html' + (DEALT ? '?mode=dealt' : '');
const tables = {}, subs = [], privSubs = [], priv = {}, rooms = {};
let seed = +(process.env.SEED || 1);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const problems = [], counts = { hands: 0, showdowns: 0, folds: 0, raises: 0, allins: 0, shows: 0, mucks: 0, rebuys: 0, voids: 0, steps: 0 };
const note = m => { if (problems.filter(p => p === m).length < 3) problems.push(m); };

function initScript(uid) {
  window.__subs = {}; window.__psubs = {}; let n = 0;
  const bridge = (...a) => window.__bridge(...a);
  window.__pokerTestBackend = {
    uid: () => uid, now: () => Date.now(),
    createTable: (gid, meta) => bridge('createTable', gid, meta), join: () => Promise.resolve(),
    subscribe(gid, h) { const id = ++n; window.__subs[id] = h; bridge('subscribe', gid, id); return () => { delete window.__subs[id]; }; },
    push(gid, wire) {
      const key = '-' + Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 8);
      const ev = Object.assign({}, wire, { t: Date.now() });
      Object.values(window.__subs).forEach(h => h.onEvent(key, ev));
      return { key, promise: bridge('push', gid, key, wire) };
    },
    setCoHost: (gid, u) => bridge('setCoHost', gid, u),
    setPrivate: (gid, u, str) => bridge('setPrivate', gid, u, str),
    subscribePrivate(gid, u, f) { const id = ++n; window.__psubs[id] = f; bridge('subscribePrivate', gid, id, u); return () => { delete window.__psubs[id]; }; },
    deleteTable: gid => bridge('deleteTable', gid),
    readRoom: code => bridge('readRoom', code), heartbeat: () => Promise.resolve(),
    setHost(gid, u, wire) { const key = '-' + Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 8); return { key, promise: bridge('setHost', gid, key, { u, wire }) }; },
  };
  window.__deliver = (id, kind, a, b) => { const h = window.__subs[id]; if (h) h[kind](a, b); };
  window.__deliverPriv = (id, v) => { const f = window.__psubs[id]; if (f) f(v); };
  window.confirm = () => true; window.alert = () => {};
  window.__toasts = [];
  // card watcher: a card on screen that changes value within the same hand (face down to up is fine)
  window.__cardChanges = []; const seen = {};
  setInterval(() => {
    if (typeof game === 'undefined' || !game) return;
    const hn = game.hand ? game.hand.no : game.handNo, mem = seen[hn] || (seen[hn] = {});
    const put = (k, v) => { if (v === null || v === undefined) return; if (mem[k] !== undefined && mem[k] !== v && window.__cardChanges.length < 20) window.__cardChanges.push(hn + ' ' + k + ': ' + mem[k] + ' -> ' + v); mem[k] = v; };
    document.querySelectorAll('[data-seat]').forEach(row => { const kind = (row.getAttribute('class') || 'x').split(' ')[0], hole = row.querySelector('.aicards, .hole') || row; [...hole.querySelectorAll('.pc')].slice(0, 2).forEach((c, i) => put(kind + row.getAttribute('data-seat') + ':' + i, c.getAttribute('data-card'))); });
    document.querySelectorAll('#myCards .pc').forEach((c, i) => put('mine:' + i, c.getAttribute('data-card')));
    document.querySelectorAll('.board .pc, #board .pc').forEach((c, i) => put('board:' + i, c.getAttribute('data-card')));
  }, 60);
  new MutationObserver(() => { const t = document.getElementById('toast'); if (t && !t.classList.contains('hidden')) window.__toasts.push(t.textContent); })
    .observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
}

async function phone(browser, uid, url) {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route('https://example.test/**', serve);
  await ctx.route('https://www.gstatic.com/**', r => r.abort());
  await ctx.exposeBinding('__bridge', async ({ page }, method, gid, x, y) => {
    const deliver = (s, kind, a, b) => s.page.evaluate(([id, k, a2, b2]) => window.__deliver(id, k, a2, b2), [s.id, kind, a, b]).catch(() => {});
    if (method === 'createTable') { tables[gid] = { meta: Object.assign({}, x, { hostSeen: Date.now() }), events: {} }; rooms[x.code] = gid; return; }
    if (method === 'readRoom') return rooms[gid] || null;
    if (method === 'setPrivate') { (priv[gid] = priv[gid] || {})[x] = y; for (const s of privSubs.filter(q => q.gid === gid && q.uid === x)) await s.page.evaluate(([id, v]) => window.__deliverPriv(id, v), [s.id, y]).catch(() => {}); return; }
    if (method === 'subscribePrivate') { const s = { page, gid, id: x, uid: y }; privSubs.push(s); await page.evaluate(([id, v]) => window.__deliverPriv(id, v), [x, (priv[gid] || {})[y] || null]).catch(() => {}); return; }
    if (method === 'subscribe') { const s = { page, gid, id: x }; subs.push(s); const t = tables[gid]; await deliver(s, 'onMeta', t ? t.meta : null); if (t) for (const k of Object.keys(t.events).sort()) await deliver(s, 'onEvent', k, t.events[k]); return; }
    if (method === 'push') { const ev = Object.assign({}, y, { t: Date.now() }); tables[gid].events[x] = ev; for (const s of subs.filter(q => q.gid === gid)) await deliver(s, 'onEvent', x, ev); return; }
    if (method === 'setCoHost') { tables[gid].meta.coHost = x; for (const s of subs.filter(q => q.gid === gid)) await deliver(s, 'onMeta', tables[gid].meta); return; }
    if (method === 'deleteTable') { const t = tables[gid]; delete tables[gid]; for (const s of subs.filter(q => q.gid === gid)) { for (const k of Object.keys(t.events)) await deliver(s, 'onRemoved', k); await deliver(s, 'onMeta', null); } }
  });
  await ctx.addInitScript(initScript, uid);
  const page = await ctx.newPage();
  page.on('pageerror', e => note(uid + ' page error: ' + e.message));
  page.on('crash', () => console.log('PAGE CRASH ' + uid + ' at ' + new Date().toISOString()));
  page.on('close', () => console.log('PAGE CLOSE ' + uid));
  page.on('console', m => { if (m.type() === 'error') note(uid + ' console error: ' + m.text().slice(0, 160)); });
  await page.goto(url);
  return page;
}

// What one phone shows and knows (read from the page's own state, not guessed).
const snapshot = p => p.evaluate(() => {
  if (typeof game === 'undefined' || !game) return null;
  const d = PokerEngine.describe(game), me = mySeat();
  const bar = document.getElementById('bar') || document.querySelector('.bar');
  const btn = document.querySelector('#btnFold, #btnCheck, #btnCall, #btnShow, #btnStartHand, #btnConfirmWinners');
  let br = btn && btn.getBoundingClientRect();
  let needScroll = false;
  if (br && (br.bottom > innerHeight + 1 || br.top < 0)) { needScroll = true; btn.scrollIntoView({ block: 'nearest' }); br = btn.getBoundingClientRect(); }
  const mine = [...document.querySelectorAll('#myCards .pc[data-card]')].map(e => +e.dataset.card);
  const others = [...document.querySelectorAll('.seat .pc[data-card]')].length;
  return {
    me, phase: d.phase, handNo: d.handNo, toAct: d.toAct, street: d.street, ended: !!game.ended,
    chips: game.players.map(p => p.chips), total: PokerEngine.chipsTotal(game),
    buyIns: game.players.reduce((a, p) => a + (p.buyIn || 0), 0),
    sideScroll: document.documentElement.scrollWidth > innerWidth + 1,
    btnOff: br ? (br.bottom > innerHeight + 1 || br.top < 0) : false, needScroll, btnId: btn && btn.id,
    deck: !!(localStorage.getItem('pokerV2Deck') || localStorage.getItem('pokerV3Deck')), mine, others,
    // whole hand screen on one page: last player row above the panel, panel not scrolling inside, page not taller than the screen
    fit: (() => {
      const rows = document.querySelectorAll('.seat'), barEl = document.querySelector('.bar');
      if (!rows.length || !barEl) return null;
      const lastRow = rows[rows.length - 1].getBoundingClientRect().bottom + window.scrollY;
      const barTop = innerHeight - barEl.getBoundingClientRect().height;
      return { ok: lastRow <= barTop + 2 && barEl.scrollHeight <= barEl.clientHeight + 2, over: Math.round(lastRow - barTop), tabs: !!document.getElementById('tabs') };
    })(),
    toasts: window.__toasts.splice(0), result: (document.getElementById('resultLine') || {}).textContent || '',
  };
});

async function click(p, sel) { const e = await p.$(sel); if (!e) return false; await e.click().catch(() => {}); return true; }

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.HOME + '/shared/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome', args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-zygote'], dumpio: !!process.env.DUMPIO });
  const t0 = Date.now();
  const names = ['Hal', 'Ann', 'Ben', 'Cy', 'Dee', 'Eve', 'Fay', 'Gus', 'Ivy'].slice(0, N);
  const host = await phone(browser, 'U0', BASE);
  await host.fill('#inHostName', names[0]);
  if (CHAOS && DEALT) { await host.click('#moreOptions summary'); await host.selectOption('#inChaos', CHAOS); }
  await host.click('#btnStartGame');
  await host.waitForSelector('#joinLink', { timeout: 15000 });
  const join = await host.textContent('#joinLink');
  const ps = [host];
  for (let i = 1; i < N; i++) {
    const p = await phone(browser, 'U' + i, join);
    await p.waitForSelector('#seatMap button[data-seat]', { timeout: 15000 });
    await host.waitForFunction(n => document.querySelectorAll('.seat').length === n, i, { timeout: 15000 });   // the previous player is seated everywhere
    await sleep(300);
    const free = await p.$$eval('#seatMap button[data-seat]', bs => bs.map(b => b.dataset.seat));
    await p.click('#seatMap button[data-seat="' + free[Math.floor(rnd() * free.length)] + '"]');
    await p.fill('#dlgName', names[i]); await p.click('#dlgOk');
    ps.push(p);
  }
  await host.waitForFunction(n => document.querySelectorAll('.seat').length === n, N, { timeout: 15000 });
  let shots = 0; const shotAt = new Set();
  const shot = async (p, tag) => { if (shotAt.has(tag) || shots > 24) return; shotAt.add(tag); shots++; await sleep(200); await p.screenshot({ path: OUT + '/' + String(shots).padStart(2, '0') + '-' + tag + '.png' }); };

  let lastProgress = Date.now(), lastKey = '', startTotal = null;
  while (Date.now() - t0 < 25 * 60 * 1000) {
    counts.steps++;
    await sleep(120);
    const snaps = await Promise.all(ps.map(snapshot));
    const s0 = snaps[0];
    if (!s0) continue;
    // ---- checks on every phone
    const settled = snaps.every(s => s && s.handNo === s0.handNo && s.phase === s0.phase && s.toAct === s0.toAct && JSON.stringify(s.chips) === JSON.stringify(s0.chips));
    snaps.forEach((s, i) => {
      if (!s) return;
      s.toasts.filter(t => /not allowed|not saved|could not|error/i.test(t)).forEach(t => note(names[i] + ' toast: ' + t));
      if (s.sideScroll) note(names[i] + ': page scrolls sideways (' + s.phase + ')');
      if (s.btnOff) note(names[i] + ': button ' + s.btnId + ' cannot be reached (' + s.phase + ')');
      if (s.needScroll) counts.scrollNeeded = (counts.scrollNeeded || 0) + 1;
      if (s.total !== s.buyIns) note('chips not conserved on ' + names[i] + ': ' + s.total + ' vs bought ' + s.buyIns);
      if (DEALT) {
        if (i > 0 && s.deck) note(names[i] + ' has the deck');
        if (s.others && s.phase === 'betting') note(names[i] + ' sees other players\' cards during betting');
      }
    });
    if (DEALT && s0.phase === 'betting') {
      const deck = JSON.parse(await host.evaluate(k => localStorage.getItem(k), 'pokerV' + VER + 'Deck') || 'null');
      for (const [i, s] of snaps.entries()) if (s && s.mine.length === 2 && deck && deck.hole && JSON.stringify(deck.hole[s.me]) !== JSON.stringify(s.mine)) note(names[i] + ' sees cards that were not dealt to them');
    }
    const key = s0.handNo + ':' + s0.phase + ':' + s0.street + ':' + s0.toAct + ':' + s0.chips.join(',');
    if (key !== lastKey) { lastKey = key; lastProgress = Date.now(); }
    if (Date.now() - lastProgress > STUCK_MS) { note('stuck for ' + Math.round(STUCK_MS / 1000) + ' s at ' + key); await Promise.all(ps.map((p, i) => p.screenshot({ path: OUT + '/stuck-' + names[i] + '.png' }))); lastProgress = Date.now(); }
    if (!settled) continue;

    // ---- act like the players would
    if (s0.phase === 'idle') {
      for (let i = 0; i < N; i++) if (snaps[i].chips[snaps[i].me] === 0 && await click(ps[i], '#btnRebuy')) { counts.rebuys++; await sleep(300); }
      if (counts.hands >= HANDS) break;
      if (s0.handNo > 0 && s0.handNo % 7 === 0) await shot(host, 'between-hands-h' + s0.handNo);
      if (await click(host, '#btnStartHand')) { counts.hands++; await sleep(DEALT ? 500 : 200); }
      continue;
    }
    if (s0.phase === 'showdown' && !DEALT) {
      await shot(host, 'showdown-pick');
      const pots = await host.$$eval('.pick', bs => [...new Set(bs.map(b => b.dataset.pot))]);
      for (const pot of pots) {
        if (await host.$('.pick.on[data-pot="' + pot + '"]')) continue;          // the app already suggests a winner: keep it
        const choices = await host.$$('.pick[data-pot="' + pot + '"]');
        if (choices.length) await choices[Math.floor(rnd() * choices.length)].click().catch(() => {});
      }
      if (await click(host, '#btnConfirmWinners')) counts.showdowns++;
      continue;
    }
    // dealt mode: show or muck when asked
    let acted = false;
    for (let i = 0; i < N && !acted; i++) {
      if (await ps[i].$('#btnShow')) {
        await shot(ps[i], 'show-or-muck');
        if (rnd() < 0.75 || !(await ps[i].$('#btnMuck'))) { await click(ps[i], '#btnShow'); counts.shows++; } else { await click(ps[i], '#btnMuck'); counts.mucks++; }
        acted = true;
      }
    }
    if (acted) continue;
    if (s0.phase !== 'betting') continue;
    const i = snaps.findIndex(s => s.me === s0.toAct);
    if (i < 0) continue;
    { const f = snaps[i].fit; if (f) { counts.turns = (counts.turns || 0) + 1; if (f.ok) counts.fits = (counts.fits || 0) + 1; else counts.maxOver = Math.max(counts.maxOver || 0, f.over); if (f.tabs) counts.tabsShown = (counts.tabsShown || 0) + 1; }
      if (f && !f.ok) await shot(ps[i], 'not-fitting'); else await shot(ps[i], 'your-turn-fits');
      if (!shotAt.has('full-page')) { shotAt.add('full-page'); await ps[i].screenshot({ path: OUT + '/full-page.png', fullPage: true }); } }
    const p = ps[i];
    for (let j = 0; j < N; j++) if (j !== i && rnd() < 0.15 && await ps[j].$('#barGrab')) {     // someone waiting drags the panel down
      const g = await ps[j].$('#barGrab'), bb = await g.boundingBox();
      const dist = Math.round(40 + rnd() * 260);
      if (bb) { await ps[j].mouse.move(bb.x + bb.width / 2, bb.y + 5); await ps[j].mouse.down(); await ps[j].mouse.move(bb.x + bb.width / 2, bb.y + dist, { steps: 4 }); await ps[j].mouse.up(); await shot(ps[j], 'panel-dragged'); }
    }
    if (DEALT && rnd() < 0.3 && await p.$('#myCardRow')) { await click(p, '#myCardRow'); await sleep(150); await shot(p, 'peek-' + (s0.street || 'pre')); }
    if (s0.street === 'flop') await shot(p, 'your-turn-flop');
    if (s0.street === 'river') await shot(p, 'your-turn-river');
    const r = rnd();
    if (r < 0.12 && await p.$('#btnFold') && !(await p.$('#btnCheck'))) { await click(p, '#btnFold'); counts.folds++; }
    else if (r < 0.27 && await p.$('#btnRaise')) {
      await click(p, '#btnRaise');
      const pre = await p.$$('.presets button');
      if (pre.length) await pre[Math.floor(rnd() * (pre.length - 1))].click().catch(() => {});
      if (counts.raises === 3) await shot(p, 'raise-panel');
      if (await click(p, '#btnConfirmRaise')) counts.raises++;
    } else if (r < 0.27 + ALLIN && await p.$('#btnAllIn')) { await click(p, '#btnAllIn'); counts.allins++; }
    else if (r < 0.27 + ALLIN && await p.$('#btnRaise') && !(await p.$('#btnAllIn'))) {        // v3: all-in sits in the raise panel
      await click(p, '#btnRaise'); await sleep(150);
      if (await click(p, '#btnRaiseAllIn')) counts.allins++; else await click(p, '#btnRaise');
    }
    else if (!(await click(p, '#btnCheck'))) await click(p, '#btnCall');
  }
  // finish the game and check the final screen everywhere
  await sleep(1500);
  const end = await snapshot(host);
  if (end && end.phase === 'idle') {
    await host.waitForSelector('#btnFinish', { timeout: 20000 }).catch(() => {});   // with chaos on it appears once the showdown is over
    await click(host, '#btnFinish');
    try { await Promise.all(ps.map(p => p.waitForSelector('#finalCard', { timeout: 10000 }))); await shot(ps[1], 'final'); }
    catch (e) { note('final screen did not appear everywhere'); }
  }
  const results = await host.evaluate(() => (document.getElementById('settlement') || {}).textContent || '');
  for (const [i, p] of ps.entries()) { const ch = await p.evaluate(() => window.__cardChanges || []).catch(() => []); ch.forEach(c => note(names[i] + ' card changed in hand ' + c)); }
  console.log(JSON.stringify({ mode: MODE, players: N, viewport: VW + 'x' + VH, minutes: +((Date.now() - t0) / 60000).toFixed(1), counts, problems, settlement: results.slice(0, 200), screenshots: OUT }, null, 1));
  await browser.close();
})().catch(e => { console.error('SOAK CRASHED', e.message); process.exit(1); });

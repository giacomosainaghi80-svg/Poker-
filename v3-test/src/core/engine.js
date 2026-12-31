/*
 * Poker engine for Poker Score v2 (no-limit Texas Hold'em chips only; real or dealt cards are handled elsewhere).
 *
 * Pure functions, no DOM, no network. The game is an append-only list of EVENTS; the state is whatever
 * replaying those events produces. Illegal events are ignored (identically on every phone) and `undo` cancels
 * the last effective event.
 *
 * Event types:
 *   init       { config: { players:[{name,chips}], sb, levelMinutes?, ladder? } }     (first event, via replay())
 *   startHand  { t }                     t = timestamp in ms (used for the blind timer)
 *   action     { seat, kind, amount? }   kind: fold | check | call | bet | raise | allin   (amount = "raise TO", street total)
 *   pickWinners{ picks:[{pot, winners:[seat,...]}] }   host picks winners of contested pots
 *   rebuy      { seat, amount }          between hands
 *   adjust     { seat, delta }           host edit, between hands
 *   join       { name, chips }           between hands
 *   leave      { seat }                  folds the hand if one is running
 *   setBlinds  { sb }                    between hands, only when the blind timer is off
 *   pause / resume { t }                 blind timer
 *   resetChips { amount }                host, between hands, engine 8+: every seated player's stack is set to `amount`; chips
 *                                        added count as a buy-in, chips taken off are set aside (cashOut), so the score stays
 *   undo       {}                        handled by replay()
 *
 * Multi-phone mode (config.multi = true, config.host = <uid>): every event also carries `by` (author uid) and `t` (server time ms).
 * Seats start empty. The engine itself checks who may do what, so illegal events are ignored identically on every phone:
 *   claim      { seat, name }            anyone, one seat each, seat must be empty
 *   release    { seat }                  host: frees a seat (the player's chips are recorded in `departed`)
 *   sitOut / sitIn { seat }              owner (or host)
 *   timeout    { seat }                  anyone seated: valid only when the turn clock has run out; auto-check or fold
 *   setCoHost  { uid }                   host only
 *   setHost    { uid }                   the host hands over hosting, or a player takes it (uid = themselves; the database rules
 *                                        decide when: the creator at any time, others after the host has been away 5 minutes). Never undone.
 *   settings   { json }                  host: {turnClock, autoDeal, hints, money, rebuyChoice, voidMinutes, showdown}
 *   endGame    {}                        host, between hands
 *   claim on a TAKEN seat = a request to get that seat back (new phone, browser data lost); the host answers with
 *   reassign   { seat, uid }            host: the seat now belongs to `uid` (chips and position unchanged)
 *   dismissRequest { uid }              host: drops a pending request
 *   arrange    { json: "[seat,...]" }   host/any single phone, between hands: new seating order (all seated players, new order); chips unchanged
 *   setDealer  { seat }                 between hands: this player gets the dealer button on the next hand
 *   action/leave/rebuy                   seat owner (host may act for any seat); self-serve rebuy only when busted, for the starting amount
 *   startHand/pickWinners/adjust/setBlinds/pause/resume/undo   host or co-host
 *
 * Dealt cards (multi-phone with config.dealt = true): the phone that writes startHand is the hand's DEALER. It shuffles, keeps
 * the deck to itself, and publishes a fingerprint of every card (fp = first 24 hex of sha256(salt + ':' + card), with a secret
 * random salt per card). Each player gets their two cards and salts privately (outside the event log). Every phone checks each
 * card that is shown against its fingerprint, so nobody (not even the dealer) can change a card during the hand.
 *   startHand  { json: {h:{seat:[fp,fp]}, b:[fp x5]} }   fingerprints of every hole card and of the five board cards
 *   board      { json: {c:[card..], s:[salt..]} }        dealer only: the flop (3), turn (1) or river (1), when phase = 'deal'
 *   board      { json: {fresh:1} }                      engine 8+: anyone seated (or the host), when every hand still in is shown,
 *                                                        nobody can bet any more and the dealer's phone has been gone for FRESH_MS:
 *                                                        the rest of the board comes from the unseen cards, shuffled with a seed
 *                                                        every phone computes the same way (fingerprints + server time + author)
 *   show       { seat, json: {c:[c1,c2], s:[s1,s2]} }    the player (or host, or dealer): phase 'reveal' (all-in, every hand is
 *                                                        turned up), phase 'show' (their turn at the river), or after the hand
 *                                                        when they won it uncontested (optional)
 *   muck       { seat }                                  phase 'show', their turn: give up the pot without showing
 *   voidHand   {}                                        cancel the hand, everyone gets back what they had when it started:
 *                                                        host/co-host when they are not the dealer (the dealer's phone is gone),
 *                                                        or anyone seated once the table setting voidMinutes has passed while
 *                                                        waiting for the dealer
 * Phases: betting -> deal (waiting for board cards) -> betting ... ; all-in: reveal -> deal ... -> paid; river: show -> paid
 * (table setting showdown 'all': river: reveal -> paid). The showdown rule is fixed per hand at startHand.
 * The pot is paid automatically to the best hand shown. Dealt cards are never undone.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./odds'));
  else root.PokerEngine = factory(root.PokerOdds);
})(typeof self !== 'undefined' ? self : this, function (OD) {
  'use strict';

  const VERSION = 15;   // 15: Skybound and Neon Labyrinth All-in Show styles (older phones show the reload notice). 14: immutable table scenic style. 13: optional one-hand UTG straddles. 12: unanimous Run it twice consent state. 10: cash out chips during the game (paidOut, payouts), chip reset that pays out. 9: a chip fix counts as a buy-in (chips added) or a cash-out (chips taken off). 2: seat-return requests, last actions. 3: arrange (seating order) and setDealer. 4: setHost. 5: dealt cards. 6: coming back keeps your stack. 7: rebuy choice, chip value. 8: showdown choice
  // Dealt cards, river showdown: 'choose' (each player shows or mucks in turn), 'all' (the dealer's phone turns up every hand),
  // 'auto' (as 'choose', but a hand that cannot win against the best hand shown is mucked for the player by their phone)
  const SHOWDOWNS = ['choose', 'all', 'auto'];
  const SCENIC_STYLES = ['casino', 'comic', 'underground', 'wonderland', 'arcana', 'clockwork', 'grimoire', 'dystopia', 'skybound', 'neonlab'];
  const FRESH_MS = 30000;   // how long an all-in waits for the dealer's phone before anyone may deal the rest
  const MAX_PLAYERS = 9;
  const STREET_NAMES = ['preflop', 'flop', 'turn', 'river'];

  const clone = o => JSON.parse(JSON.stringify(o));
  const fail = error => ({ error });
  const isInt = n => Number.isInteger(n);

  // ------------------------------------------------------------------ card fingerprints (SHA-256, synchronous, ASCII input)
  const SHA_K = [], SHA_H = [];
  (function () {
    const frac = x => ((x - Math.floor(x)) * 4294967296) >>> 0;
    for (let n = 2, found = 0; found < 64; n++) {
      let prime = true;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
      if (!prime) continue;
      if (found < 8) SHA_H.push(frac(Math.sqrt(n)));
      SHA_K.push(frac(Math.cbrt(n)));
      found++;
    }
  })();
  function sha256hex(str) {
    const bytes = [];
    for (let i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i) & 0xff);
    const bits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bits >>> (i * 8)) & 0xff);
    const H = SHA_H.slice(), W = new Array(64);
    const rot = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < bytes.length; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rot(W[i - 15], 7) ^ rot(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rot(W[i - 2], 17) ^ rot(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + W[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const FP_RE = /^[0-9a-f]{24}$/, SALT_RE = /^[0-9a-f]{32}$/;
  const isCard = c => isInt(c) && c >= 0 && c < 52;
  const cardFp = (card, salt) => sha256hex(salt + ':' + card).slice(0, 24);
  const cardOk = (fp, card, salt) => isCard(card) && typeof salt === 'string' && SALT_RE.test(salt) && cardFp(card, salt) === fp;
  function parseJson(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  // ------------------------------------------------------------------ blinds
  // Ladder of small blinds: 1,2,3,4,5,6,8,10,15,20,25,30,40,50,60,80,100,150,... starting at `startSb`.
  function makeLadder(startSb, count) {
    count = count || 20;
    const out = [startSb];
    const mult = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
    for (let k = 1; out.length < count; k *= 10) {
      for (const m of mult) {
        const v = m * k;
        if (Number.isInteger(v) && v > out[out.length - 1]) out.push(v);
        if (out.length >= count) break;
      }
    }
    return out;
  }

  function blindsAt(st, t) {
    if (st.levelMinutes > 0 && st.ladder && st.timer.startT !== null) {
      let elapsed = t - st.timer.startT - st.timer.pausedMs;
      if (st.timer.pausedAt !== null) elapsed -= (t - st.timer.pausedAt);
      const level = Math.max(0, Math.floor(elapsed / (st.levelMinutes * 60000)));
      const i = Math.min(level, st.ladder.length - 1);
      return { sb: st.ladder[i], bb: st.ladder[i] * 2, level: i };
    }
    return { sb: st.sb, bb: st.sb * 2, level: 0 };
  }

  // ------------------------------------------------------------------ setup
  function createMulti(cfg) {
    if (typeof cfg.host !== 'string' || !cfg.host) throw new Error('host is required');
    if (!isInt(cfg.sb) || cfg.sb < 1) throw new Error('small blind must be a whole number of at least 1');
    if (!isInt(cfg.startChips) || cfg.startChips < 1) throw new Error('starting chips must be a whole number of at least 1');
    const levelMinutes = cfg.levelMinutes > 0 ? cfg.levelMinutes : 0;
    const legacyChristmas = (cfg.engineVersion || 0) >= 9 && cfg.chaos === 4;
    const chaos = (cfg.engineVersion || 0) >= 8 && isInt(cfg.chaos) && cfg.chaos >= 0 && cfg.chaos <= 3 ? cfg.chaos : legacyChristmas ? 1 : 0;
    const chaosTheme = cfg.chaosTheme === 'xmas' || legacyChristmas ? 'xmas' : null;
    if (cfg.sceneStyle !== undefined && cfg.sceneStyle !== null && !SCENIC_STYLES.includes(cfg.sceneStyle)) throw new Error('unknown All-in Show style');
    const sceneStyle = (cfg.engineVersion || 0) >= 14 && SCENIC_STYLES.includes(cfg.sceneStyle) ? cfg.sceneStyle : null;
    return {
      v: VERSION, multi: true, host: cfg.host, coHost: null, startChips: cfg.startChips,
      turnClock: isInt(cfg.turnClock) && cfg.turnClock > 0 && cfg.turnClock <= 600 ? cfg.turnClock : 0,
      autoDeal: !!cfg.autoDeal, sessionPaused: false, sessionPausedTimer: false, ended: false, departed: [], requests: [], now: 0,
      keepStack: (cfg.engineVersion || 0) >= 6,   // a player who left and sits down again gets their old stack back
      v7: (cfg.engineVersion || 0) >= 7, rebuyChoice: (cfg.engineVersion || 0) >= 7 && !!cfg.rebuyChoice, money: moneyOf(cfg.money),
      v8: (cfg.engineVersion || 0) >= 8, v9: (cfg.engineVersion || 0) >= 9, v10: (cfg.engineVersion || 0) >= 10, v11: (cfg.engineVersion || 0) >= 11, v12: (cfg.engineVersion || 0) >= 12, v13: (cfg.engineVersion || 0) >= 13, v14: (cfg.engineVersion || 0) >= 14, straddleAllowed: (cfg.engineVersion || 0) >= 13 && !!cfg.straddleAllowed, nextStraddle: null, runTwiceAllowed: (cfg.engineVersion || 0) >= 12 && cfg.runTwiceAllowed !== false, sbSteps: (cfg.engineVersion || 0) >= 11 && cfg.sbSteps !== false, autoCoHost: (cfg.engineVersion || 0) >= 8 && !!cfg.autoCoHost,
      chaos, chaosTheme, sceneStyle, showdown: (cfg.engineVersion || 0) >= 8 && SHOWDOWNS.includes(cfg.showdown) ? cfg.showdown : 'choose',
      dealt: !!cfg.dealt, hints: cfg.hints !== false,
      voidMinutes: isInt(cfg.voidMinutes) && cfg.voidMinutes > 0 && cfg.voidMinutes <= 60 ? cfg.voidMinutes : 0,
      players: Array.from({ length: MAX_PLAYERS }, (_, i) => ({ seat: i, name: '', chips: 0, buyIn: 0, status: 'empty', uid: null, sittingOut: false })),
      sb: cfg.sb, bb: cfg.sb * 2, levelMinutes, ladder: levelMinutes ? (cfg.ladder || makeLadder(cfg.sb, 25)) : null,
      timer: { startT: null, pausedMs: 0, pausedAt: null },
      button: null, handNo: 0, hand: null, lastResult: null,
    };
  }

  function createGame(cfg) {
    if (cfg && cfg.multi) return createMulti(cfg);
    if (!cfg || !Array.isArray(cfg.players)) throw new Error('players are required');
    if (cfg.players.length < 2 || cfg.players.length > MAX_PLAYERS) throw new Error('2 to ' + MAX_PLAYERS + ' players');
    if (!isInt(cfg.sb) || cfg.sb < 1) throw new Error('small blind must be a whole number of at least 1');
    const players = cfg.players.map((p, i) => {
      if (!isInt(p.chips) || p.chips < 1) throw new Error('starting chips must be a whole number of at least 1');
      return { seat: i, name: String(p.name || 'Player ' + (i + 1)).slice(0, 20), chips: p.chips, buyIn: p.chips, status: 'active' };
    });
    const levelMinutes = cfg.levelMinutes > 0 ? cfg.levelMinutes : 0;
    return {
      v: VERSION, players, sb: cfg.sb, bb: cfg.sb * 2, money: moneyOf(cfg.money), v8: (cfg.engineVersion || 0) >= 8, v9: (cfg.engineVersion || 0) >= 9, v10: (cfg.engineVersion || 0) >= 10, v11: (cfg.engineVersion || 0) >= 11, v12: (cfg.engineVersion || 0) >= 12, v13: (cfg.engineVersion || 0) >= 13, v14: (cfg.engineVersion || 0) >= 14, straddleAllowed: (cfg.engineVersion || 0) >= 13 && !!cfg.straddleAllowed, nextStraddle: null, sbSteps: (cfg.engineVersion || 0) >= 11 && cfg.sbSteps !== false,
      levelMinutes, ladder: levelMinutes ? (cfg.ladder || makeLadder(cfg.sb, 25)) : null,
      sessionPaused: false, sessionPausedTimer: false,
      timer: { startT: null, pausedMs: 0, pausedAt: null },
      button: null, handNo: 0, hand: null, lastResult: null,
    };
  }

  // ------------------------------------------------------------------ helpers
  // Self-serve rebuy amounts: the starting stack, or (rebuy choice) half, full or double it.
  const rebuyAmounts = st => st.rebuyChoice ? [Math.max(1, Math.round(st.startChips / 2)), st.startChips, st.startChips * 2] : [st.startChips];
  // Chip value for the settlement: { chips: 1000, amount: 10, cur: '€' } means 1,000 chips = €10. Display only.
  function moneyOf(m) {
    if (!m || typeof m !== 'object') return null;
    const chips = m.chips, amount = Number(m.amount), cur = String(m.cur || '').slice(0, 3);
    if (!isInt(chips) || chips < 1 || !(amount > 0) || amount > 1e6) return null;
    return { chips, amount: Math.round(amount * 100) / 100, cur };
  }
  const potTotal = h => Object.values(h.seats).reduce((a, s) => a + s.total, 0);

  // Sum of every chip in the game (stacks + chips in the pot). Must stay constant during play.
  function chipsTotal(st) {
    const gone = (st.departed || []).reduce((a, d) => a + d.chips, 0);
    return gone + st.players.reduce((a, p) => {
      const hs = st.hand && st.hand.seats[p.seat];
      return a + (hs ? hs.chips + hs.total : p.chips);
    }, 0);
  }

  function nextAfter(list, seat) {
    for (const s of list) if (s > seat) return s;
    return list[0];
  }

  function findNext(h, from, can) {
    const n = h.order.length;
    const i0 = h.order.indexOf(from);
    for (let k = 1; k <= n; k++) {
      const s = h.order[(i0 + k) % n];
      if (!can.includes(s)) continue;
      const x = h.seats[s];
      if (!x.acted || x.bet < h.currentBet) return s;
    }
    return null;
  }

  function pay(s, amount) {
    const p = Math.min(amount, s.chips);
    s.chips -= p; s.bet += p; s.total += p;
    if (s.chips === 0) s.allIn = true;
    return p;
  }

  // ------------------------------------------------------------------ pots
  // entries: [{seat, total, folded}]. Returns contested/auto pots and refunds (see V2_SPEC section 4).
  function buildPots(entries) {
    const levels = [...new Set(entries.map(e => e.total).filter(t => t > 0))].sort((a, b) => a - b);
    const raw = [], refunds = [];
    let prev = 0;
    for (const L of levels) {
      let amount = 0;
      const contributors = [];
      for (const e of entries) {
        const part = Math.min(e.total, L) - Math.min(e.total, prev);
        if (part > 0) { amount += part; contributors.push({ seat: e.seat, part }); }
      }
      const eligible = entries.filter(e => !e.folded && e.total >= L).map(e => e.seat).sort((a, b) => a - b);
      if (eligible.length === 0) {
        contributors.forEach(c => refunds.push({ seat: c.seat, amount: c.part }));
      } else {
        const uncalled = eligible.length === 1 && contributors.length === 1 && contributors[0].seat === eligible[0];
        raw.push({ amount, eligible, auto: eligible.length === 1, uncalled });
      }
      prev = L;
    }
    const pots = [];
    for (const p of raw) {
      const last = pots[pots.length - 1];
      if (last && last.uncalled === p.uncalled && last.eligible.join() === p.eligible.join()) last.amount += p.amount;
      else pots.push({ ...p });
    }
    return { pots, refunds };
  }

  // Splits `amount` between winners; odd chips go to the winners closest to the left of the button.
  function splitPot(amount, winners, button, nSeats) {
    const order = winners.slice().sort((a, b) => ((a - button - 1 + nSeats) % nSeats) - ((b - button - 1 + nSeats) % nSeats));
    const base = Math.floor(amount / order.length);
    let rem = amount - base * order.length;
    const out = {};
    for (const w of order) { out[w] = base + (rem > 0 ? 1 : 0); if (rem > 0) rem--; }
    return out;
  }

  // Suggested winners for pot `i` given the picks made so far: the previous contested pot's winners who are eligible.
  function suggestWinners(pots, picks, i) {
    for (let j = i - 1; j >= 0; j--) {
      if (picks[j] && picks[j].length) return picks[j].filter(w => pots[i].eligible.includes(w));
    }
    return [];
  }


  function nextHandPositions(st) {
    const active = st.players.filter(p => p.status === 'active' && p.chips > 0 && !p.sittingOut).map(p => p.seat);
    if (active.length < 2) return { active, button: null, sbSeat: null, bbSeat: null, utgSeat: null };
    const forced = Number.isInteger(st.forceButton) && active.includes(st.forceButton) ? st.forceButton : null;
    const button = forced !== null ? forced : st.button === null ? active[0] : nextAfter(active, st.button);
    const sbSeat = active.length === 2 ? button : nextAfter(active, button);
    const bbSeat = nextAfter(active, sbSeat);
    const utgSeat = active.length >= 3 ? nextAfter(active, bbSeat) : null;
    return { active, button, sbSeat, bbSeat, utgSeat };
  }
  // ------------------------------------------------------------------ hand lifecycle
  function startHand(st, ev) {
    if (st.sessionPaused) return fail('the session is paused');
    if (st.hand) return fail('a hand is already in progress');
    const t = Number.isFinite(ev.t) ? ev.t : 0;
    const active = st.players.filter(p => p.status === 'active' && p.chips > 0 && !p.sittingOut).map(p => p.seat);
    if (active.length < 2) return fail('need at least 2 players with chips');
    if (st.levelMinutes > 0 && st.timer.startT === null) st.timer.startT = t;
    const b = blindsAt(st, t);
    st.sb = b.sb; st.bb = b.bb;
    const forced = Number.isInteger(st.forceButton) && active.includes(st.forceButton) ? st.forceButton : null;
    const button = forced !== null ? forced : st.button === null ? active[0] : nextAfter(active, st.button);
    st.forceButton = null;
    st.button = button;
    let sbSeat, bbSeat;
    if (active.length === 2) { sbSeat = button; bbSeat = nextAfter(active, button); }
    else { sbSeat = nextAfter(active, button); bbSeat = nextAfter(active, sbSeat); }
    let commit = null, handRunTwiceAllowed = false;
    if (st.dealt) {
      const o = typeof ev.json === 'string' ? parseJson(ev.json) : null;
      if (!o || !o.h || typeof o.h !== 'object' || !Array.isArray(o.b) || o.b.length !== 5 || !o.b.every(f => FP_RE.test(f))) return fail('the dealer must send the card fingerprints');
      handRunTwiceAllowed = !!st.runTwiceAllowed;
      const needsRun2 = handRunTwiceAllowed;
      if (needsRun2 && (!Array.isArray(o.r) || o.r.length !== 5 || !o.r.every(f => FP_RE.test(f)))) return fail('the dealer must commit the second runout');
      if (!needsRun2 && o.r !== undefined) return fail('this table does not support a second runout');
      const keys = Object.keys(o.h);
      if (keys.length !== active.length || !active.every(s => Array.isArray(o.h[s]) && o.h[s].length === 2 && o.h[s].every(f => FP_RE.test(f)))) return fail('the card fingerprints do not match the players in the hand');
      commit = { h: {}, b: o.b.slice() };
      if (needsRun2) commit.r = o.r.slice();
      active.forEach(s => { commit.h[s] = o.h[s].slice(); });
      const allCommitments = [].concat(...Object.values(commit.h), commit.b, commit.r || []);
      if (new Set(allCommitments).size !== active.length * 2 + 5 + (needsRun2 ? 5 : 0)) return fail('two cards have the same fingerprint');
    }
    const seats = {};
    for (const s of active) {
      seats[s] = { seat: s, start: st.players[s].chips, chips: st.players[s].chips, bet: 0, total: 0, folded: false, allIn: false, acted: false, faced: 0 };
    }
    pay(seats[sbSeat], st.sb);
    pay(seats[bbSeat], st.bb);
    const predictedUtg = active.length >= 3 ? nextAfter(active, bbSeat) : null;
    const selectedStraddle = st.straddleAllowed && st.nextStraddle && st.nextStraddle.seat === predictedUtg ? st.nextStraddle : null;
    const straddleAmount = selectedStraddle ? st.bb * selectedStraddle.multiplier : 0;
    const straddleSeat = selectedStraddle && seats[predictedUtg].chips >= straddleAmount ? predictedUtg : null;
    if (straddleSeat !== null) pay(seats[straddleSeat], straddleAmount);
    st.nextStraddle = null;
    st.handNo += 1;
    st.hand = {
      no: st.handNo, button, sbSeat, bbSeat, straddleSeat, straddleAmount: straddleSeat === null ? 0 : straddleAmount, sb: st.sb, bb: st.bb, street: 0, phase: 'betting',
      order: active, seats, currentBet: straddleSeat === null ? st.bb : straddleAmount, lastRaise: straddleSeat === null ? st.bb : straddleAmount, toAct: null, cursor: straddleSeat === null ? bbSeat : straddleSeat, runout: false,
      pots: null, refunds: null,
    };
    if (st.dealt) Object.assign(st.hand, { dealer: ev.by, dealerLocked: false, fallback: null, commit, board: [], cards: {}, mucked: {}, aggr: null, showOrder: null, showTurn: null, waitStart: null, showdown: st.showdown || 'choose', runTwiceAllowed: handRunTwiceAllowed, runTwice: { offered: false, eligible: [], votes: {}, resolved: null } });
    st.lastResult = null;
    return settle(st);
  }

  function vacate(st, seat) {
    const p = st.players[seat];
    if (p.status === 'empty') return;
    st.departed = st.departed || [];
    const back = st.keepStack && p.uid && st.players.find(q => q !== p && q.uid === p.uid && q.status === 'active');
    if (back) { back.chips += p.chips; back.buyIn += p.buyIn; back.cashOut = (back.cashOut || 0) + (p.cashOut || 0); back.paidOut = (back.paidOut || 0) + (p.paidOut || 0); }   // they already sat down again: the old stack follows them
    else st.departed.push({ name: p.name, uid: p.uid, buyIn: p.buyIn, chips: p.chips, cashOut: p.cashOut || 0, paidOut: p.paidOut || 0 });
    Object.assign(p, { name: '', uid: null, chips: 0, buyIn: 0, cashOut: 0, paidOut: 0, status: 'empty', sittingOut: false });
    st.requests = (st.requests || []).filter(q => q.seat !== seat);
  }

  function closeHand(st, payouts, result) {
    const h = st.hand;
    for (const s of Object.values(h.seats)) st.players[s.seat].chips = s.chips + (payouts[s.seat] || 0);
    const seats = {};
    for (const s of Object.values(h.seats)) seats[s.seat] = { start: s.start, total: s.total, folded: s.folded, allIn: s.allIn };
    result.info = { button: h.button, sbSeat: h.sbSeat, bbSeat: h.bbSeat, straddleSeat: h.straddleSeat, straddleAmount: h.straddleAmount || 0, sb: h.sb, bb: h.bb, street: h.street, runout: h.runout, runTwice: !!(h.runTwice && h.runTwice.resolved === true), order: h.order.slice(), seats };
    if (st.dealt) {
      for (const s of Object.keys(h.mucked || {})) if (seats[s]) seats[s].mucked = true;
      result.board = h.board.slice();
      if (h.boards) result.boards = h.boards.map(board => board.slice());
      if (h.fresh) result.fresh = Object.assign({}, h.fresh);
      if (h.fallback) result.fallback = clone(h.fallback);
      result.cards = clone(h.cards);
      result.names = {};
      Object.assign(result.names, OD.namesFor(h.cards, h.board));
      if (h.boards) result.boardNames = h.boards.map(board => OD.namesFor(h.cards, board));
      if (result.kind === 'uncontested' && !h.cards[result.winner]) result.showable = { seat: result.winner, fp: h.commit.h[result.winner].slice() };
    }
    st.lastResult = result;
    st.hand = null;
    if (st.multi) st.players.forEach(p => { if (p.status === 'left') vacate(st, p.seat); });
  }

  function endUncontested(st, winner) {
    const h = st.hand;
    const amount = potTotal(h);
    const net = {};
    for (const s of Object.values(h.seats)) net[s.seat] = -s.total;
    net[winner] += amount;
    closeHand(st, { [winner]: amount }, { hand: h.no, kind: 'uncontested', winner, amount, pots: [], net });
  }

  function toShowdown(st) {
    const h = st.hand;
    h.phase = 'showdown';
    h.toAct = null;
    const bp = buildPots(h.order.map(s => ({ seat: s, total: h.seats[s].total, folded: h.seats[s].folded })));
    h.pots = bp.pots; h.refunds = bp.refunds;
    if (h.pots.every(p => p.auto)) return award(st, []);
  }

  // Decides who acts next, or ends the street / hand. Called after every change to the hand.
  function settle(st) {
    const h = st.hand;
    const live = h.order.filter(s => !h.seats[s].folded);
    if (live.length === 1) return endUncontested(st, live[0]);
    const can = live.filter(s => !h.seats[s].allIn);
    const matched = can.every(s => h.seats[s].bet >= h.currentBet);
    const acted = can.every(s => h.seats[s].acted);
    const complete = can.length === 0 || (can.length === 1 && matched) || (acted && matched);
    if (!complete) {
      const nxt = findNext(h, h.cursor, can);
      if (nxt !== null) { h.toAct = nxt; h.turnStart = st.now; return; }
    }
    h.toAct = null;
    if (st.dealt) return roundOverDealt(st);
    if (h.street === 3 || can.length <= 1) {
      if (h.street < 3) h.runout = true;
      return toShowdown(st);
    }
    h.street += 1;
    openStreet(st, can);
  }

  function openStreet(st, can) {
    const h = st.hand;
    h.phase = 'betting';
    h.currentBet = 0;
    h.lastRaise = h.bb;
    for (const s of h.order) { const x = h.seats[s]; x.bet = 0; x.acted = false; x.faced = 0; x.last = null; }
    h.cursor = h.button;
    h.aggr = null;
    h.toAct = findNext(h, h.cursor, can);
    h.turnStart = st.now;
  }

  // ------------------------------------------------------------------ dealt cards: what happens when a betting round is over
  const liveOf = h => h.order.filter(s => !h.seats[s].folded);
  function waitDealer(st, phase) { const h = st.hand; h.phase = phase; h.toAct = null; h.waitStart = st.now; }

  function offerRunTwice(st, live) {
    const h = st.hand, rt = h.runTwice;
    if (!h.runTwiceAllowed || !rt || rt.resolved !== null || h.street >= 3 || !h.runout) return false;
    if (!rt.offered) {
      rt.offered = true;
      rt.eligible = live.slice().sort((a, b) => a - b);
      rt.votes = {};
      h.phase = 'runTwiceOffer';
      h.toAct = null;
      h.waitStart = st.now;
      rt.initiatedBy = null;
      rt.deadline = st.now + 5000;
    }
    return rt.resolved === null;
  }

  function runTwiceVote(st, ev) {
    const h = st.hand, rt = h && h.runTwice;
    if (!st.dealt || !h || !['runTwiceOffer','runTwiceVote'].includes(h.phase) || !rt || !rt.offered || rt.resolved !== null) return fail('Run it twice is not awaiting a decision');
    if (!isInt(ev.seat) || !rt.eligible.includes(ev.seat)) return fail('that player is not eligible to vote');
    if (Object.prototype.hasOwnProperty.call(rt.votes, ev.seat)) return fail('that player already voted');
    if (ev.kind !== 'yes' && ev.kind !== 'no') return fail('vote yes or no');
    if (h.phase === 'runTwiceOffer' && ev.kind === 'yes') {
      h.phase = 'runTwiceVote';
      rt.initiatedBy = ev.seat;
      rt.deadline = st.now + (st.turnClock > 0 ? st.turnClock * 1000 : 20000);
    }
    rt.votes[ev.seat] = ev.kind === 'yes';
    if (ev.kind === 'no') rt.resolved = false;
    else if (rt.eligible.every(seat => rt.votes[seat] === true)) {
      if (!h.runTwiceAllowed || !h.commit || !Array.isArray(h.commit.r) || h.commit.r.length !== 5) return fail('this hand did not commit a second runout');
      rt.resolved = true;
      h.boards = [h.board, h.board.slice()];
      h.dealRun = 0;
    }
    if (rt.resolved !== null) return roundOverDealt(st);
    return null;
  }

  function roundOverDealt(st) {
    const h = st.hand;
    const live = liveOf(h);
    if (live.length === 1) return endUncontested(st, live[0]);
    const can = live.filter(s => !h.seats[s].allIn);
    if (h.street < 3 && can.length > 1 && !h.runout) return waitDealer(st, 'deal');
    if (h.street < 3) h.runout = true;
    if (offerRunTwice(st, live)) return null;
    // all-in: every hand is turned up, then the board runs out; 'everyone shows' tables turn every hand up at the river too
    if (h.runout || live.some(s => h.seats[s].allIn) || h.showdown === 'all') {
    if (h.runTwice && h.runTwice.resolved === true) {
      if (live.some(s => !h.cards[s])) return waitDealer(st, 'reveal');
      if (h.boards[0].length < 5) { h.dealRun = 0; return waitDealer(st, 'deal'); }
      if (h.boards[1].length < 5) { h.dealRun = 1; return waitDealer(st, 'deal'); }
      return awardDealtTwice(st);
    }
      if (live.some(s => !h.cards[s])) return waitDealer(st, 'reveal');
      if (h.board.length < 5) return waitDealer(st, 'deal');
      return awardDealt(st);
    }
    // river showdown: the last player who bet or raised on the river shows first, otherwise the first player left of the button
    const first = h.aggr !== null && live.includes(h.aggr) ? h.aggr : nextAfter(live, h.button);
    const i0 = live.indexOf(first);
    h.showOrder = live.slice(i0).concat(live.slice(0, i0));
    h.phase = 'show';
    h.waitStart = st.now;
    return nextShow(st);
  }

  // Next player to show or muck; the last player left after everyone else mucked wins without showing.
  function nextShow(st) {
    const h = st.hand;
    const pending = h.showOrder.filter(s => !h.cards[s] && !h.mucked[s] && !h.seats[s].folded);
    const contenders = h.showOrder.filter(s => !h.mucked[s] && !h.seats[s].folded);
    if (contenders.length === 1 && Object.keys(h.cards).length === 0) return awardDealt(st);
    if (pending.length === 0) return awardDealt(st);
    h.showTurn = pending[0];
    h.turnStart = st.now;
  }

  function awardDealt(st) {
    const h = st.hand;
    h.phase = 'showdown';
    h.toAct = null; h.showTurn = null;
    const bp = buildPots(h.order.map(s => ({ seat: s, total: h.seats[s].total, folded: h.seats[s].folded || !!h.mucked[s] })));
    h.pots = bp.pots; h.refunds = bp.refunds;
    const score = {};
    for (const s of Object.keys(h.cards)) score[s] = OD.evalHand(h.cards[s].concat(h.board));
    const picks = [];
    h.pots.forEach((p, i) => {
      if (p.auto) return;
      const shown = p.eligible.filter(s => score[s] !== undefined);
      const pool = shown.length ? shown : p.eligible;
      const best = Math.max(...pool.map(s => score[s] === undefined ? -1 : score[s]));
      picks.push({ pot: i, winners: pool.filter(s => (score[s] === undefined ? -1 : score[s]) === best) });
    });
    return award(st, picks);
  }


  function splitPotTwice(amount, winnersByBoard, button, nSeats) {
    if (!Array.isArray(winnersByBoard) || winnersByBoard.length !== 2 || winnersByBoard.some(winners => !Array.isArray(winners) || !winners.length)) throw new Error('two boards need winners');
    const amounts = [Math.ceil(amount / 2), Math.floor(amount / 2)], aggregate = {}, boards = [];
    winnersByBoard.forEach((winners, board) => {
      const shares = splitPot(amounts[board], winners, button, nSeats);
      Object.keys(shares).forEach(seat => { aggregate[seat] = (aggregate[seat] || 0) + shares[seat]; });
      boards.push({ board, amount: amounts[board], winners: winners.slice(), shares });
    });
    return { shares: aggregate, boards };
  }
  function awardDealtTwice(st) {
    const h = st.hand;
    h.phase = 'showdown'; h.toAct = null; h.showTurn = null;
    const bp = buildPots(h.order.map(s => ({ seat: s, total: h.seats[s].total, folded: h.seats[s].folded || !!h.mucked[s] })));
    h.pots = bp.pots; h.refunds = bp.refunds;
    const payouts = {}, potResults = [];
    const scores = h.boards.map(board => {
      const out = {};
      for (const seat of Object.keys(h.cards)) out[seat] = OD.evalHand(h.cards[seat].concat(board));
      return out;
    });
    h.pots.forEach((pot, potIndex) => {
      if (pot.uncalled) {
        const seat = pot.eligible[0], shares = { [seat]: pot.amount };
        payouts[seat] = (payouts[seat] || 0) + pot.amount;
        potResults.push({ amount: pot.amount, eligible: pot.eligible.slice(), winners: [seat], shares, uncalled: true, boards: [] });
        return;
      }
      const winnersByBoard = h.boards.map((board, run) => {
        const shown = pot.eligible.filter(seat => scores[run][seat] !== undefined);
        const pool = shown.length ? shown : pot.eligible;
        const best = Math.max(...pool.map(seat => scores[run][seat] === undefined ? -1 : scores[run][seat]));
        return pool.filter(seat => (scores[run][seat] === undefined ? -1 : scores[run][seat]) === best);
      });
      const split = splitPotTwice(pot.amount, winnersByBoard, h.button, st.players.length);
      Object.keys(split.shares).forEach(seat => { payouts[seat] = (payouts[seat] || 0) + split.shares[seat]; });
      potResults.push({ amount: pot.amount, eligible: pot.eligible.slice(), winners: [...new Set(split.boards.flatMap(result => result.winners))], shares: split.shares, uncalled: false, boards: split.boards });
    });
    for (const refund of h.refunds || []) payouts[refund.seat] = (payouts[refund.seat] || 0) + refund.amount;
    const net = {};
    for (const seat of Object.values(h.seats)) net[seat.seat] = (payouts[seat.seat] || 0) - seat.total;
    closeHand(st, payouts, { hand: h.no, kind: 'showdown', runTwice: true, boards: h.boards.map(board => board.slice()), pots: potResults, refunds: h.refunds || [], net });
  }

  // All-in, every hand still in is shown and the dealer's phone is gone: may this author deal every unfinished runout now?
  function canFresh(st, by, t) {
    const h = st.hand;
    if (!st.v8 || !st.dealt || !h || h.phase !== 'deal' || by === h.dealer) return false;
    const live = liveOf(h);
    if (!(h.runout || live.filter(s => !h.seats[s].allIn).length <= 1) || !live.every(s => h.cards[s])) return false;
    if (!(isHostBy(st, by) || st.players.some(p => p.uid === by && p.status === 'active'))) return false;
    const targets = h.runTwice && h.runTwice.resolved === true ? h.boards : [h.board];
    if (!targets || !targets.some(board => board.length < 5)) return false;
    return Number.isFinite(h.waitStart) && Number.isFinite(t) && t - h.waitStart >= FRESH_MS;
  }
  function freshBoard(st, ev) {
    const h = st.hand;
    if (!canFresh(st, ev.by, ev.t)) return fail('the dealer\'s cards are still needed');
    const targets = h.runTwice && h.runTwice.resolved === true ? h.boards : [h.board];

    const known = new Set([].concat(...targets, ...Object.values(h.cards)));
    const rest = [];
    for (let c = 0; c < 52; c++) if (!known.has(c)) rest.push(c);
    const seed = JSON.stringify({ b: h.commit.b, r: h.commit.r || [], boards: targets, t: ev.t, by: ev.by });
    let hex = sha256hex(seed), k = 0;
    const next = () => { if (k + 8 > hex.length) { hex = sha256hex(hex); k = 0; } const v = parseInt(hex.slice(k, k + 8), 16); k += 8; return v; };
    const runs = {};
    targets.forEach((board, run) => {
      const from = board.length, cards = [];
      while (board.length < 5) {
        const i = next() % rest.length, card = rest.splice(i, 1)[0];
        board.push(card); cards.push(card); known.add(card);
      }
      if (cards.length) runs[run] = { from, cards };
    });
    h.board = targets[0];
    h.street = 3;
    h.dealerLocked = true;
    h.fallback = { by: ev.by, t: ev.t, originalDealer: h.dealer, dealerLocked: true, runs };
    h.fresh = { by: ev.by, from: Math.min(...Object.values(runs).map(run => run.from)), runs: clone(runs) };
    return roundOverDealt(st);
  }

  function applyBoard(st, ev) {
    const h = st.hand;
    if (!st.dealt || !h) return fail('no hand in progress');
    if (typeof ev.json === 'string' && /"fresh"/.test(ev.json)) return freshBoard(st, ev);
    if (h.dealerLocked && ev.by === h.dealer) return fail('the original dealer is locked out after fallback dealing');
    if (ev.by !== h.dealer) return fail('only the dealer of this hand deals the board');
    if (h.phase !== 'deal') return fail('no cards are needed now');
    const o = typeof ev.json === 'string' ? parseJson(ev.json) : null;
    const twice = h.runTwice && h.runTwice.resolved === true;
    const run = twice ? (o && o.run) : 0;
    if (run !== (twice ? h.dealRun : 0)) return fail('the wrong runout was dealt');
    const target = twice ? h.boards[run] : h.board;
    const commits = run === 1 ? h.commit.r : h.commit.b;
    if (!Array.isArray(commits) || commits.length !== 5) return fail('this hand did not commit that runout');
    const n = target.length === 0 ? 3 : 1;
    if (!o || !Array.isArray(o.c) || !Array.isArray(o.s) || o.c.length !== n || o.s.length !== n) return fail('wrong number of board cards');
    const known = new Set([].concat(h.board, ...(h.boards || []), ...Object.values(h.cards)));
    for (let i = 0; i < n; i++) {
      const at = target.length + i;
      if (!cardOk(commits[at], o.c[i], o.s[i])) return fail('a board card does not match its fingerprint');
      if (known.has(o.c[i])) return fail('that card is already on the table');
      known.add(o.c[i]);
    }
    target.push(...o.c);
    if (run === 0) { h.board = target; h.street = Math.max(h.street, target.length === 3 ? 1 : target.length === 4 ? 2 : 3); }
    const live = liveOf(h), can = live.filter(s => !h.seats[s].allIn);
    if (twice || h.runout || can.length <= 1) return roundOverDealt(st);
    openStreet(st, can);
  }

  function checkHole(commitFp, o) {
    if (!o || !Array.isArray(o.c) || !Array.isArray(o.s) || o.c.length !== 2 || o.s.length !== 2) return 'show both cards';
    if (o.c[0] === o.c[1]) return 'the two cards are the same';
    if (!commitFp || !cardOk(commitFp[0], o.c[0], o.s[0]) || !cardOk(commitFp[1], o.c[1], o.s[1])) return 'those cards do not match the cards dealt';
    return null;
  }

  function applyShow(st, ev) {
    const h = st.hand;
    if (!st.dealt) return fail('the app does not deal cards in this game');
    const o = typeof ev.json === 'string' ? parseJson(ev.json) : null;
    if (!h) {                                                         // after an uncontested hand: the winner may show
      const r = st.lastResult;
      if (!r || !r.showable || r.showable.seat !== ev.seat) return fail('nothing to show now');
      const bad = checkHole(r.showable.fp, o);
      if (bad) return fail(bad);
      r.cards = r.cards || {}; r.names = r.names || {};
      r.cards[ev.seat] = o.c.slice();
      Object.assign(r.names, OD.namesFor(r.cards, r.board || []));
      r.showable = null;
      return null;
    }
    const s = h.seats[ev.seat];
    if (!s || s.folded || h.mucked[ev.seat]) return fail('that player is not in the hand');
    if (h.cards[ev.seat]) return fail('those cards are already shown');
    if (h.phase === 'show') { if (h.showTurn !== ev.seat) return fail('it is not that player\'s turn to show'); }
    else if (h.phase !== 'reveal') return fail('cards are shown at the end of the hand');
    const bad = checkHole(h.commit.h[ev.seat], o);
    if (bad) return fail(bad);
    const known = new Set(h.board.concat(...Object.values(h.cards)));
    if (known.has(o.c[0]) || known.has(o.c[1])) return fail('that card is already on the table');
    h.cards[ev.seat] = o.c.slice();
    if (h.phase === 'show') return nextShow(st);
    if (liveOf(h).every(x => h.cards[x])) return roundOverDealt(st);
    return null;
  }

  function applyMuck(st, ev) {
    const h = st.hand;
    if (!st.dealt || !h || h.phase !== 'show') return fail('nothing to muck now');
    if (h.showTurn !== ev.seat) return fail('it is not that player\'s turn');
    h.mucked[ev.seat] = true;
    return nextShow(st);
  }

  // voidHand: is it allowed now for this author?
  function canVoid(st, by, t) {
    const h = st.hand;
    if (!st.dealt || !h) return false;
    if (isHostBy(st, by) && by !== h.dealer) return true;
    return st.voidMinutes > 0 && (h.phase === 'deal' || h.phase === 'reveal') && Number.isFinite(h.waitStart) && Number.isFinite(t) && t - h.waitStart >= st.voidMinutes * 60000;
  }
  function voidHand(st, ev) {
    if (!canVoid(st, ev.by, ev.t)) return fail(st.hand ? 'the hand cannot be cancelled now' : 'no hand in progress');
    const h = st.hand, payouts = {}, net = {};
    for (const s of Object.values(h.seats)) { payouts[s.seat] = s.total; net[s.seat] = 0; }
    closeHand(st, payouts, { hand: h.no, kind: 'void', pots: [], net });
    return null;
  }

  // ------------------------------------------------------------------ actions
  function legalActions(st, seat) {
    const h = st.hand;
    if (!h || h.phase !== 'betting' || h.toAct !== seat) return { canAct: false };
    const s = h.seats[seat];
    const toCall = Math.max(0, h.currentBet - s.bet);
    const maxTo = s.chips + s.bet;
    const hasRights = !s.acted || (h.currentBet - s.faced) >= h.lastRaise;
    const aggressive = maxTo > h.currentBet && hasRights;
    const unitSb = st.sbSteps ? Math.max(1, h.sb || 1) : 1;            // table option (engine 11): bets in whole small blinds
    const minTo = Math.min(maxTo, Math.ceil((h.currentBet + h.lastRaise) / unitSb) * unitSb);
    const P = potTotal(h);
    const unit = Math.max(1, h.sb || 1);                               // pot-size buttons land on whole small blinds (no 73-chip raises)
    const at = f => Math.max(minTo, Math.min(maxTo, Math.round((h.currentBet + f * (P + toCall)) / unit) * unit));
    return {
      canAct: true, pot: P, toCall, callAmount: Math.min(toCall, s.chips), currentBet: h.currentBet,
      canFold: true, canCheck: toCall === 0, canCall: toCall > 0,
      canBet: h.currentBet === 0 && aggressive, canRaise: h.currentBet > 0 && aggressive,
      canAllIn: s.chips > 0 && (maxTo <= h.currentBet || aggressive),
      minTo, maxTo, allInTo: maxTo, unit: unitSb,
      presets: aggressive ? { min: minTo, half: at(0.5), threeQuarter: at(0.75), pot: at(1), twoPot: at(2), allIn: maxTo } : null,
    };
  }

  function raiseTo(h, s, to) {
    pay(s, to - s.bet);
    const inc = to - h.currentBet;
    if (inc >= h.lastRaise) h.lastRaise = inc;
    h.currentBet = to;
  }

  function applyAction(st, ev) {
    const h = st.hand;
    if (!h || h.phase !== 'betting') return fail('no betting round in progress');
    const L = legalActions(st, ev.seat);
    if (!L.canAct) return fail('not this player\'s turn');
    const s = h.seats[ev.seat];
    const betBefore = h.currentBet;
    switch (ev.kind) {
      case 'fold': s.folded = true; break;
      case 'check': if (!L.canCheck) return fail('cannot check, there is a bet to call'); break;
      case 'call': if (!L.canCall) return fail('nothing to call'); pay(s, L.callAmount); break;
      case 'bet': case 'raise': {
        if (ev.kind === 'bet' ? !L.canBet : !L.canRaise) return fail('cannot ' + ev.kind + ' now');
        const to = ev.amount;
        if (!isInt(to)) return fail('amount must be a whole number');
        if (L.unit > 1 && to !== L.maxTo && to % L.unit !== 0) return fail('bet in steps of ' + L.unit + ' (the small blind)');
        if (to > L.maxTo) return fail('more chips than the player has');
        if (to < L.minTo) return fail('below the minimum ' + ev.kind);
        raiseTo(h, s, to);
        break;
      }
      case 'allin':
        if (!L.canAllIn) return fail('cannot go all-in now');
        if (L.maxTo <= h.currentBet) pay(s, L.callAmount); else raiseTo(h, s, L.maxTo);
        break;
      default: return fail('unknown action');
    }
    s.acted = true;
    s.faced = h.currentBet;
    h.cursor = ev.seat;
    if (h.currentBet > betBefore) h.aggr = ev.seat;                   // last player to bet or raise (shows first at the river)
    const shown = ev.kind === 'fold' || ev.kind === 'check' ? 0 : s.bet;
    s.last = { kind: ev.kind, amount: shown };
    h.lastAction = { seat: ev.seat, kind: ev.kind, amount: shown, street: h.street, timeout: !!ev.timeout };
    return settle(st);
  }

  // ------------------------------------------------------------------ showdown / award
  function award(st, picks) {
    const h = st.hand;
    const chosen = {};
    for (const p of picks || []) chosen[p.pot] = p.winners;
    const payouts = {};
    const potResults = [];
    for (let i = 0; i < h.pots.length; i++) {
      const pot = h.pots[i];
      let winners;
      if (pot.auto) winners = pot.eligible;
      else {
        winners = chosen[i];
        if (!Array.isArray(winners) || winners.length === 0) return fail('pick at least one winner for pot ' + (i + 1));
        if (new Set(winners).size !== winners.length) return fail('duplicate winner');
        if (!winners.every(w => pot.eligible.includes(w))) return fail('a winner is not eligible for pot ' + (i + 1));
      }
      const shares = splitPot(pot.amount, winners, h.button, st.players.length);
      for (const w of Object.keys(shares)) payouts[w] = (payouts[w] || 0) + shares[w];
      potResults.push({ amount: pot.amount, eligible: pot.eligible, winners: winners.slice(), shares, uncalled: !!pot.uncalled });
    }
    for (const r of h.refunds || []) payouts[r.seat] = (payouts[r.seat] || 0) + r.amount;
    const net = {};
    for (const s of Object.values(h.seats)) net[s.seat] = (payouts[s.seat] || 0) - s.total;
    closeHand(st, payouts, { hand: h.no, kind: 'showdown', pots: potResults, refunds: h.refunds || [], net });
  }

  function pickWinners(st, ev) {
    if (st.dealt) return fail('the app decides the winner when it deals the cards');
    if (!st.hand || st.hand.phase !== 'showdown') return fail('no showdown in progress');
    return award(st, ev.picks);
  }

  // ------------------------------------------------------------------ other events
  function seatOf(st, seat) { return isInt(seat) ? st.players[seat] : undefined; }

  const isHostBy = (st, by) => typeof by === 'string' && by !== '' && (by === st.host || (!!st.coHost && by === st.coHost));

  // Multi-phone only: who may write which event. (The database rules check identity and event type; this checks ownership.)
  function authorize(st, ev) {
    const by = ev.by;
    if (typeof by !== 'string' || !by) return fail('missing author');
    const host = isHostBy(st, by);
    const owner = isInt(ev.seat) && !!st.players[ev.seat] && st.players[ev.seat].uid === by && st.players[ev.seat].status !== 'empty';
    switch (ev.type) {
      case 'startHand': case 'pickWinners': case 'adjust': case 'resetChips': case 'cashOut': case 'release': case 'setBlinds': case 'pause': case 'resume':
      case 'settings': case 'endGame': case 'undo': case 'reassign': case 'dismissRequest': case 'arrange': case 'setDealer':
        return host ? null : fail('host only');
      case 'setCoHost': return by === st.host ? null : fail('host only');
      case 'setHost': return (by === st.host || ev.uid === by) ? null : fail('host only');
      case 'runTwiceVote':
        return owner ? null : fail('not your seat');
      case 'rebuy': case 'action': case 'straddleNext': case 'sitOut': case 'sitIn': case 'leave':
        return (owner || host) ? null : fail('not your seat');
      case 'show': case 'muck':
        return (owner || host || (!!st.hand && st.hand.dealer === by)) ? null : fail('not your seat');
      case 'board': return null;                                    // the engine checks it is the hand's dealer
      case 'voidHand': return (host || st.players.some(p => p.uid === by && p.status === 'active')) ? null : fail('only seated players can cancel a hand');
      case 'timeout':
        return (host || st.players.some(p => p.uid === by && p.status === 'active')) ? null : fail('only seated players can call time');
      case 'claim': return null;
      default: return fail('unknown event type');
    }
  }

  function apply(state, ev) {
    if (!ev || typeof ev.type !== 'string') return fail('bad event');
    const st = clone(state);
    if (Number.isFinite(ev.t)) st.now = ev.t;
    if (st.multi) {
      const a = authorize(st, ev);
      if (a) return a;
      if (st.ended) return fail('the game has ended');
    }
    let r;
    switch (ev.type) {
      case 'startHand': r = startHand(st, ev); break;
      case 'action': r = applyAction(st, ev); break;
      case 'runTwiceVote': r = runTwiceVote(st, ev); break;
      case 'pickWinners': r = pickWinners(st, ev); break;
      case 'board': r = applyBoard(st, ev); break;
      case 'show': r = applyShow(st, ev); break;
      case 'muck': r = applyMuck(st, ev); break;
      case 'voidHand': r = voidHand(st, ev); break;
      case 'rebuy': {
        const p = seatOf(st, ev.seat);   // amounts a player may take by themselves: rebuyAmounts(st)
        if (!p) return fail('no such seat');
        if (st.hand) return fail('rebuy is only allowed between hands');
        if (!isInt(ev.amount) || ev.amount < 1) return fail('amount must be a positive whole number');
        if (st.multi && !isHostBy(st, ev.by) && (p.chips > 0 || !rebuyAmounts(st).includes(ev.amount))) return fail(st.rebuyChoice ? 'self-serve rebuy is only for a player with no chips, for half, the full or double the starting stack' : 'self-serve rebuy is only for a player with no chips, for the starting amount');
        if (st.multi && p.status !== 'active') return fail('that seat is not in the game');
        p.chips += ev.amount; p.buyIn += ev.amount; p.status = 'active';
        break;
      }
      case 'resetChips': {
        if (!st.v8) return fail('this table was created with an older version');
        if (st.hand) return fail('reset the chips between hands');
        if (!isInt(ev.amount) || ev.amount < 1) return fail('amount must be a positive whole number');
        const seated = st.players.filter(p => p.status === 'active');
        if (!seated.length) return fail('nobody is seated');
        const payNow = st.v10 && ev.json === '{"pay":1}';               // cash out now: the extra is paid from the box at once
        for (const p of seated) {
          const d = ev.amount - p.chips;
          if (d > 0) p.buyIn += d;
          else if (payNow && d < 0) { p.paidOut = (p.paidOut || 0) - d; st.payouts = (st.payouts || []).concat([{ afterHand: st.handNo, seat: p.seat, name: p.name, chips: -d, reset: true }]); }
          else p.cashOut = (p.cashOut || 0) - d;
          p.chips = ev.amount;
        }
        st.resets = (st.resets || []).concat([{ afterHand: st.handNo, amount: ev.amount }]);
        break;
      }
      case 'cashOut': {                                                 // a player takes chips off the table for cash from the box
        if (!st.v10) return fail('this table was created with an older version');
        const p = seatOf(st, ev.seat);
        if (!p || p.status !== 'active') return fail('no such player');
        if (st.hand) return fail('cash out between hands');
        if (!isInt(ev.amount) || ev.amount < 1 || ev.amount > p.chips) return fail('cash out 1 to ' + p.chips + ' chips');
        p.chips -= ev.amount; p.paidOut = (p.paidOut || 0) + ev.amount;
        st.payouts = (st.payouts || []).concat([{ afterHand: st.handNo, seat: p.seat, name: p.name, chips: ev.amount }]);
        break;
      }
      case 'adjust': {
        const p = seatOf(st, ev.seat);
        if (!p) return fail('no such seat');
        if (st.hand) return fail('adjust is only allowed between hands');
        if (!isInt(ev.delta) || p.chips + ev.delta < 0) return fail('invalid adjustment');
        p.chips += ev.delta;
        if (st.v9) { if (ev.delta > 0) p.buyIn += ev.delta; else p.cashOut = (p.cashOut || 0) - ev.delta; }   // the results keep adding up
        break;
      }
      case 'join': {                              // one phone only; during a hand the new player waits for the next one
        if (st.players.length >= MAX_PLAYERS) return fail('table is full');
        if (!isInt(ev.chips) || ev.chips < 1) return fail('chips must be a positive whole number');
        const seat = st.players.length;
        st.players.push({ seat, name: String(ev.name || 'Player ' + (seat + 1)).slice(0, 20), chips: ev.chips, buyIn: ev.chips, status: 'active' });
        break;
      }
      case 'leave': case 'release': {
        const p = seatOf(st, ev.seat);
        if (!p) return fail('no such seat');
        if (st.multi && p.status === 'empty') return fail('that seat is empty');
        if (st.nextStraddle && st.nextStraddle.seat === ev.seat) st.nextStraddle = null;
        if (st.hand && st.hand.phase === 'showdown') return fail('pick the winners first');
        p.status = 'left';
        if (st.hand) {
          const h = st.hand, s = h.seats[ev.seat];
          if ((h.phase === 'runTwiceOffer' || h.phase === 'runTwiceVote') && h.runTwice && h.runTwice.eligible.includes(ev.seat) && !Object.prototype.hasOwnProperty.call(h.runTwice.votes, ev.seat)) {
            h.runTwice.votes[ev.seat] = false;
            h.runTwice.resolved = false;
            r = roundOverDealt(st);
          }
          if (s && !s.folded && st.dealt && h.phase !== 'betting') {
            // dealt cards, between betting rounds: an all-in player stays in the hand; at the river showdown leaving = mucking
            if (h.phase === 'show') { if (!h.cards[ev.seat] && !h.mucked[ev.seat]) { h.mucked[ev.seat] = true; r = nextShow(st); } }
            else if (!s.allIn) {
              s.folded = true;
              const live = liveOf(h);
              if (live.length === 1) r = endUncontested(st, live[0]);
              else if (h.phase === 'reveal' && live.every(x => h.cards[x])) r = roundOverDealt(st);
            }
          } else if (s && !s.folded) {
            s.folded = true;
            if (h.toAct === ev.seat) h.cursor = ev.seat;
            r = settle(st);
          }
        }
        if (st.multi && !st.hand && p.status === 'left') vacate(st, ev.seat);
        break;
      }
      case 'claim': {
        if (!st.multi) return fail('not a multi-phone game');
        const p = seatOf(st, ev.seat);
        if (!p) return fail('no such seat');
        if (p.status === 'empty' && st.nextStraddle && st.nextStraddle.seat === p.seat) st.nextStraddle = null;
        const mine = st.players.find(q => q.uid === ev.by && q.status === 'left');
        if (mine && st.v8) {                                              // left during this hand and back: same seat, folded until it ends
          mine.status = 'active'; mine.sittingOut = false;
          st.requests = (st.requests || []).filter(q => q.uid !== ev.by);
          break;
        }
        if (st.players.some(q => q.uid === ev.by && q.status !== 'empty')) return fail('you already have a seat');
        const name = String(ev.name || '').trim().slice(0, 20);
        if (!name) return fail('a name is required');
        if (p.status !== 'empty') {
          if (p.status !== 'active' && !(p.status === 'left' && st.v8)) return fail('that seat is not in the game');
          st.requests = (st.requests || []).filter(q => q.uid !== ev.by);
          st.requests.push({ seat: p.seat, uid: ev.by, name, t: Number.isFinite(ev.t) ? ev.t : 0 });
          break;
        }
        if (st.players.some(q => q.status !== 'empty' && q.name.toLowerCase() === name.toLowerCase())) return fail('that name is already used');
        const gone = st.keepStack ? (st.departed || []).findIndex(d => d.uid === ev.by) : -1;
        const pendingLeave = st.keepStack && st.players.some(q => q.uid === ev.by && q.status === 'left');
        if (gone >= 0) {                                                  // coming back: same stack, same buy-in, one line in the results
          const g = st.departed.splice(gone, 1)[0];
          Object.assign(p, { name, uid: ev.by, chips: g.chips, buyIn: g.buyIn, cashOut: g.cashOut || 0, paidOut: g.paidOut || 0, status: 'active', sittingOut: false });
        } else if (pendingLeave) return fail('you left during this hand: sit down again when it is over, with your chips');
        else Object.assign(p, { name, uid: ev.by, chips: st.startChips, buyIn: st.startChips, cashOut: 0, paidOut: 0, status: 'active', sittingOut: false });
        st.requests = (st.requests || []).filter(q => q.uid !== ev.by);
        break;
      }
      case 'sitOut': case 'sitIn': {
        const p = seatOf(st, ev.seat);
        if (!p || p.status !== 'active') return fail('no such player');
        p.sittingOut = ev.type === 'sitOut';
        break;
      }
      case 'timeout': {
        const h = st.hand;
        if (h && (h.phase === 'runTwiceOffer' || h.phase === 'runTwiceVote')) {
          const rt = h.runTwice;
          if (!rt || !rt.eligible.includes(ev.seat) || Object.prototype.hasOwnProperty.call(rt.votes, ev.seat)) return fail('that vote is not pending');
          if (!(Number.isFinite(rt.deadline) && Number.isFinite(ev.t) && ev.t >= rt.deadline)) return fail('time has not run out');
          r = runTwiceVote(st, { seat: ev.seat, kind: 'no' });
          break;
        }
        if (!st.multi || !(st.turnClock > 0)) return fail('there is no turn clock');
        if (!h || h.phase !== 'betting' || h.toAct !== ev.seat) return fail('it is not that player\'s turn');
        if (!(Number.isFinite(h.turnStart) && Number.isFinite(ev.t) && ev.t - h.turnStart >= st.turnClock * 1000)) return fail('time has not run out');
        const L = legalActions(st, ev.seat);
        r = applyAction(st, { seat: ev.seat, kind: L.canCheck ? 'check' : 'fold', timeout: true });
        break;
      }
      case 'setCoHost':
        st.coHost = (typeof ev.uid === 'string' && ev.uid) ? ev.uid : null;
        break;
      case 'setHost':
        if (!st.multi || typeof ev.uid !== 'string' || !ev.uid) return fail('missing user');
        st.host = ev.uid;
        if (st.coHost === ev.uid) st.coHost = null;
        break;
      case 'reassign': {
        const p = seatOf(st, ev.seat);
        if (!st.multi || !p || !(p.status === 'active' || (p.status === 'left' && st.v8))) return fail('no such player');
        if (typeof ev.uid !== 'string' || !ev.uid) return fail('missing user');
        if (st.players.some(q => q.uid === ev.uid && q.status !== 'empty' && q.seat !== p.seat)) return fail('that person already has another seat');
        if (st.nextStraddle && st.nextStraddle.seat === p.seat && p.uid !== ev.uid) st.nextStraddle = null;
        p.uid = ev.uid;
        if (p.status === 'left') { p.status = 'active'; p.sittingOut = false; }   // left during the hand (crash, new phone): back in
        st.requests = (st.requests || []).filter(q => q.uid !== ev.uid && q.seat !== p.seat);
        break;
      }
      case 'arrange': {
        if (st.hand) return fail('change the seating between hands');
        let order;
        try { order = JSON.parse(ev.json); } catch (e) { return fail('seating must be valid JSON'); }
        const seated = st.players.filter(p => p.status !== 'empty').map(p => p.seat);
        if (!Array.isArray(order) || order.length !== seated.length || !order.every(isInt) || new Set(order).size !== order.length || !order.every(x => seated.includes(x))) return fail('the new order must list every seated player once');
        const map = {};
        order.forEach((old, i) => { map[old] = i; });
        const moved = order.map((old, i) => Object.assign({}, st.players[old], { seat: i }));
        const empties = [];
        for (let i = moved.length; i < st.players.length; i++) empties.push({ seat: i, name: '', chips: 0, buyIn: 0, status: 'empty', uid: null, sittingOut: false });
        st.players = moved.concat(st.multi ? empties : []);
        st.button = st.button !== null && map[st.button] !== undefined ? map[st.button] : null;
        st.forceButton = Number.isInteger(st.forceButton) && map[st.forceButton] !== undefined ? map[st.forceButton] : null;
        st.nextStraddle = null;
        st.requests = (st.requests || []).filter(q => map[q.seat] !== undefined).map(q => Object.assign({}, q, { seat: map[q.seat] }));
        if (st.lastResult) st.lastResult.showable = null;
        break;
      }
      case 'setDealer': {
        if (st.hand) return fail('choose the dealer between hands');
        const p = seatOf(st, ev.seat);
        if (!p || p.status !== 'active') return fail('no such player');
        st.forceButton = ev.seat;
        st.nextStraddle = null;
        break;
      }
      case 'straddleNext': {
        if (!st.v13 || !st.straddleAllowed) return fail('straddles are not allowed at this table');
        if (st.hand) return fail('choose a straddle between hands');
        const positions = nextHandPositions(st);
        if (positions.active.length < 3 || positions.utgSeat === null) return fail('heads-up tables cannot straddle');
        if (ev.seat !== positions.utgSeat) return fail('only the next UTG player may straddle');
        if (ev.amount === 0) { st.nextStraddle = null; break; }
        if (![2,3,4].includes(ev.amount)) return fail('straddle must be 2, 3, or 4 big blinds');
        const player = st.players[ev.seat], amount = st.bb * ev.amount;
        if (!player || player.chips < amount) return fail('not enough chips for that straddle');
        st.nextStraddle = { seat: ev.seat, multiplier: ev.amount };
        break;
      }
      case 'dismissRequest': {
        const before = (st.requests || []).length;
        st.requests = (st.requests || []).filter(q => q.uid !== ev.uid);
        if (st.requests.length === before) return fail('no such request');
        break;
      }
      case 'settings': {
        let o;
        try { o = JSON.parse(ev.json); } catch (e) { return fail('settings must be valid JSON'); }
        if (!o || typeof o !== 'object') return fail('settings must be an object');
        if (o.sessionPaused !== undefined) {
          if (st.hand) return fail('pause the session between hands');
          const paused = !!o.sessionPaused;
          if (paused !== !!st.sessionPaused) {
            if (!Number.isFinite(ev.t)) return fail('session pause needs a timestamp');
            if (paused && st.levelMinutes > 0 && st.timer.startT !== null && st.timer.pausedAt === null) { st.timer.pausedAt = ev.t; st.sessionPausedTimer = true; }
            if (!paused && st.sessionPausedTimer && st.timer.pausedAt !== null) { st.timer.pausedMs += ev.t - st.timer.pausedAt; st.timer.pausedAt = null; st.sessionPausedTimer = false; }
            st.sessionPaused = paused;
          }
        }
        if (o.turnClock !== undefined) { if (!isInt(o.turnClock) || o.turnClock < 0 || o.turnClock > 600) return fail('turn clock must be 0 to 600 seconds'); st.turnClock = o.turnClock; }
        if (o.autoDeal !== undefined) st.autoDeal = !!o.autoDeal;
        if (o.hints !== undefined) st.hints = !!o.hints;
        if (o.chaos !== undefined) {
          if (!st.v8) return fail('this table was created with an older version');
          if (o.chaos === 4 && st.v9) { st.chaos = 1; st.chaosTheme = 'xmas'; }
          else { if (!isInt(o.chaos) || o.chaos < 0 || o.chaos > 3) return fail('All-in Show intensity is 0 to 3'); st.chaos = o.chaos; }
        }
        if (o.chaosTheme !== undefined) { if (!st.v8) return fail('this table was created with an older version'); if (o.chaosTheme !== null && o.chaosTheme !== '' && o.chaosTheme !== 'xmas') return fail('unknown All-in Show theme'); st.chaosTheme = o.chaosTheme === 'xmas' ? 'xmas' : null; }
        if (o.sceneStyle !== undefined) return fail('All-in Show style is fixed for this table');
        if (o.autoCoHost !== undefined) { if (!st.v8) return fail('this table was created with an older version'); st.autoCoHost = !!o.autoCoHost; }
        if (o.money !== undefined) st.money = moneyOf(o.money);
        if (o.rebuyChoice !== undefined) { if (!st.v7) return fail('this table was created with an older version'); st.rebuyChoice = !!o.rebuyChoice; }
        if (o.runTwiceAllowed !== undefined) { if (!st.v12) return fail('this table was created with an older version'); st.runTwiceAllowed = !!o.runTwiceAllowed; }
        if (o.straddleAllowed !== undefined) { if (!st.v13) return fail('this table was created with an older version'); st.straddleAllowed = !!o.straddleAllowed; if (!st.straddleAllowed) st.nextStraddle = null; }
        if (o.showdown !== undefined) { if (!st.v8) return fail('this table was created with an older version'); if (!SHOWDOWNS.includes(o.showdown)) return fail('unknown showdown rule'); st.showdown = o.showdown; }   // from the next hand
        if (o.voidMinutes !== undefined) { if (!isInt(o.voidMinutes) || o.voidMinutes < 0 || o.voidMinutes > 60) return fail('cancel time must be 0 to 60 minutes'); st.voidMinutes = o.voidMinutes; }
        break;
      }
      case 'endGame':
        if (st.hand) return fail('finish the hand first');
        st.ended = true;
        break;
      case 'setBlinds':
        if (st.hand) return fail('change blinds between hands');
        if (st.levelMinutes > 0) return fail('the blind timer controls the blinds');
        if (!isInt(ev.sb) || ev.sb < 1) return fail('invalid small blind');
        st.sb = ev.sb; st.bb = ev.sb * 2;
        break;
      case 'pause':
        if (st.levelMinutes > 0 && st.timer.pausedAt === null && Number.isFinite(ev.t)) st.timer.pausedAt = ev.t;
        else return fail('cannot pause');
        break;
      case 'resume':
        if (st.sessionPaused) return fail('resume the session first');
        if (st.timer.pausedAt !== null && Number.isFinite(ev.t)) { st.timer.pausedMs += ev.t - st.timer.pausedAt; st.timer.pausedAt = null; }
        else return fail('not paused');
        break;
      default: return fail('unknown event type');
    }
    if (r && r.error) return r;
    return { state: st };
  }

  const DEALT_TYPES = ['startHand', 'board', 'show', 'muck', 'voidHand'];
  // Replays an event list. The first event must be `init`. Illegal events are skipped; `undo` reverts the last effective event.
  function replay(events) {
    let state = null, init = null;
    const stack = [], ignored = [], effective = [];
    (events || []).forEach((ev, i) => {
      if (ev && ev.type === 'init') {
        if (state !== null) { ignored.push({ i, error: 'already initialised' }); return; }
        try { state = createGame(ev.config); init = ev.config; } catch (e) { ignored.push({ i, error: e.message }); }
        return;
      }
      if (state === null) { ignored.push({ i, error: 'game not initialised' }); return; }
      if (ev && ev.type === 'undo') {
        if (state.multi && !isHostBy(state, ev.by)) { ignored.push({ i, error: 'host only' }); return; }
        if (effective.length && effective[effective.length - 1].type === 'setHost') { ignored.push({ i, error: 'a host change cannot be undone' }); return; }
        if (effective.length && effective[effective.length - 1].type === 'runTwiceVote') { ignored.push({ i, error: 'a Run-it-twice vote cannot be undone' }); return; }
        if (state.dealt && effective.length && DEALT_TYPES.includes(effective[effective.length - 1].type)) { ignored.push({ i, error: 'dealt cards cannot be undone' }); return; }
        const prev = stack.pop();
        if (prev) { state = prev; effective.pop(); } else ignored.push({ i, error: 'nothing to undo' });
        return;
      }
      const r = apply(state, ev);
      if (r.error) { ignored.push({ i, error: r.error }); return; }
      stack.push(state);
      effective.push(ev);
      state = r.state;
    });
    return { state, ignored, effective, init };
  }

  // ------------------------------------------------------------------ view model for the UI
  function nextButtonOf(st) {
    const active = st.players.filter(p => p.status === 'active' && p.chips > 0 && !p.sittingOut).map(p => p.seat);
    if (active.length < 2) return null;
    if (Number.isInteger(st.forceButton) && active.includes(st.forceButton)) return st.forceButton;
    return st.button === null ? active[0] : nextAfter(active, st.button);
  }

  function describe(st) {
    const h = st.hand;
    const players = st.players.map(p => {
      const hs = h && h.seats[p.seat];
      return {
        seat: p.seat, name: p.name, status: p.status,
        chips: hs ? hs.chips : p.chips, bet: hs ? hs.bet : 0, total: hs ? hs.total : 0,
        inHand: !!hs, folded: hs ? hs.folded : false, allIn: hs ? hs.allIn : false,
        isButton: st.button === p.seat, isSB: !!h && h.sbSeat === p.seat, isBB: !!h && h.bbSeat === p.seat, isStraddle: !!h && h.straddleSeat === p.seat, isToAct: !!h && h.toAct === p.seat,
        uid: p.uid || null, sittingOut: !!p.sittingOut, buyIn: p.buyIn, cashOut: p.cashOut || 0, paidOut: p.paidOut || 0, last: hs && hs.last ? hs.last : null,
      };
    });
    let pots = [];
    if (h) {
      pots = h.phase === 'showdown' && h.pots ? h.pots
        : buildPots(h.order.map(s => ({ seat: s, total: h.seats[s].total, folded: h.seats[s].folded }))).pots;
    }
    return {
      handNo: st.handNo, phase: h ? h.phase : 'idle', street: h ? STREET_NAMES[h.street] : null, runout: h ? h.runout : false,
      pot: h ? potTotal(h) : 0, pots, currentBet: h ? h.currentBet : 0, toAct: h ? h.toAct : null,
      sb: st.sb, bb: st.bb, button: st.button, players, lastResult: st.lastResult,
      multi: !!st.multi, host: st.host || null, coHost: st.coHost || null, ended: !!st.ended, departed: st.departed || [],
      turnDeadline: (h && (h.phase === 'betting' || h.phase === 'show') && st.turnClock > 0 && Number.isFinite(h.turnStart)) ? h.turnStart + st.turnClock * 1000 : null,
      turnClock: st.turnClock || 0, autoDeal: !!st.autoDeal, sessionPaused: !!st.sessionPaused,
      lastAction: h && h.lastAction ? h.lastAction : null, requests: st.requests || [],
      nextButton: h ? null : nextButtonOf(st),
      dealt: !!st.dealt, hints: st.hints !== false, voidMinutes: st.voidMinutes || 0,
      resets: st.resets || [], payouts: st.payouts || [], v8: !!st.v8, v9: !!st.v9, v10: !!st.v10, v11: !!st.v11, v12: !!st.v12, v13: !!st.v13, v14: !!st.v14, straddleAllowed: !!st.straddleAllowed, nextStraddle: st.nextStraddle ? clone(st.nextStraddle) : null, nextUtgSeat: h ? null : nextHandPositions(st).utgSeat, straddleSeat: h ? h.straddleSeat : null, straddleAmount: h ? h.straddleAmount : 0, runTwiceAllowed: !!st.runTwiceAllowed, runTwice: h && h.runTwice ? clone(h.runTwice) : null, sbSteps: !!st.sbSteps, autoCoHost: !!st.autoCoHost, chaos: st.chaos || 0, chaosTheme: st.chaosTheme || null, sceneStyle: SCENIC_STYLES.includes(st.sceneStyle) ? st.sceneStyle : null,
      showdown: st.showdown || 'choose', handShowdown: h && h.showdown ? h.showdown : null,
      board: h && h.board ? h.board.slice() : [], boards: h && h.boards ? h.boards.map(board => board.slice()) : null, dealRun: h && Number.isInteger(h.dealRun) ? h.dealRun : 0, cards: h && h.cards ? clone(h.cards) : {}, mucked: h && h.mucked ? clone(h.mucked) : {},
      showTurn: h && h.phase === 'show' ? h.showTurn : null, dealer: h && h.dealer ? h.dealer : null, dealerLocked: !!(h && h.dealerLocked), fallback: h && h.fallback ? clone(h.fallback) : null,
      waitStart: h && (h.phase === 'deal' || h.phase === 'reveal') ? h.waitStart : null,
    };
  }

  // Seats that get cards if a hand starts now (the dealer needs them before writing startHand).
  const seatsForNextHand = st => st.players.filter(p => p.status === 'active' && p.chips > 0 && !p.sittingOut).map(p => p.seat);
  // Checks a player's private cards against the current hand's fingerprints.
  const holeMatches = (st, seat, cards, salts) => !!(st.hand && st.hand.commit && checkHole(st.hand.commit.h[seat], { c: cards, s: salts }) === null);

  return {
    VERSION, STREET_NAMES, SHOWDOWNS, SCENIC_STYLES, createGame, apply, replay, legalActions, buildPots, splitPot, splitPotTwice, suggestWinners,
    makeLadder, blindsAt, describe, potTotal, chipsTotal, isHostBy, rebuyAmounts,
    sha256hex, cardFp, cardOk, seatsForNextHand, holeMatches, canVoid, canFresh, FRESH_MS,
  };
});


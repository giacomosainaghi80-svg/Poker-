/*
 * Texas Hold'em hand evaluator and Monte Carlo equity simulator (copied unchanged from the point tracker's Odds tab).
 * Card id = rank*4 + suit; rank 0..12 = 2..A, suit 0..3 = spades, hearts, diamonds, clubs.
 *   PokerOdds.simulate(nPlayers, holes, boardKnown, trials) -> { win:[], tie:[], eq:[] }   (null hole cards are dealt at random)
 *   PokerOdds.handName(cards)  -> "Flush, ace high", "Two pair, kings and fours", ... (best hand out of 2 to 7 cards)
 *   PokerOdds.category(score)  -> 0 high card ... 8 straight flush (score = evalHand(cards))
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PokerOdds = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RANKS = '23456789TJQKA';
  const SUITS = ['\u2660', '\u2665', '\u2666', '\u2663'];
  const cardName = id => RANKS[id >> 2] + SUITS[id & 3];
  const isRed = id => (id & 3) === 1 || (id & 3) === 2;

  const B5 = 371293; // 13^5
  function enc(a) { let v = 0; for (let i = 0; i < 5; i++) v = v * 13 + (a[i] || 0); return v; }
  function straightHigh(m) {
    for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h;
    if ((m & 15) === 15 && ((m >> 12) & 1)) return 3; // wheel A-2-3-4-5
    return -1;
  }
  function topRanks(m, k) {
    const out = [];
    for (let r = 12; r >= 0 && out.length < k; r--) if ((m >> r) & 1) out.push(r);
    return out;
  }
  // Best 5-card hand out of up to 7 cards -> comparable number (higher wins)
  function evalHand(cs) {
    const rc = new Array(13).fill(0), sc = [0, 0, 0, 0], sm = [0, 0, 0, 0];
    let mask = 0;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i], r = c >> 2, s = c & 3;
      rc[r]++; sc[s]++; sm[s] |= 1 << r; mask |= 1 << r;
    }
    for (let s = 0; s < 4; s++) {
      if (sc[s] >= 5) {
        const sh = straightHigh(sm[s]);
        if (sh >= 0) return 8 * B5 + sh;
        return 5 * B5 + enc(topRanks(sm[s], 5));
      }
    }
    let quad = -1;
    const trips = [], pairs = [], singles = [];
    for (let r = 12; r >= 0; r--) {
      const n = rc[r];
      if (n === 4) quad = r; else if (n === 3) trips.push(r); else if (n === 2) pairs.push(r); else if (n === 1) singles.push(r);
    }
    if (quad >= 0) {
      let k = -1;
      for (let r = 12; r >= 0; r--) if (r !== quad && rc[r] > 0) { k = r; break; }
      return 7 * B5 + enc([quad, k]);
    }
    if (trips.length && (trips.length > 1 || pairs.length)) {
      const p = trips.length > 1 ? Math.max(trips[1], pairs.length ? pairs[0] : -1) : pairs[0];
      return 6 * B5 + enc([trips[0], p]);
    }
    const sh = straightHigh(mask);
    if (sh >= 0) return 4 * B5 + sh;
    if (trips.length) return 3 * B5 + enc([trips[0], singles[0], singles[1]]);
    if (pairs.length >= 2) {
      const k = Math.max(pairs.length > 2 ? pairs[2] : -1, singles.length ? singles[0] : -1);
      return 2 * B5 + enc([pairs[0], pairs[1], k]);
    }
    if (pairs.length === 1) return B5 + enc([pairs[0], singles[0], singles[1], singles[2]]);
    return enc(topRanks(mask, 5));
  }

  // Monte Carlo: deal the unknown cards at random `trials` times.
  function simulate(n, holes, boardKnown, trials) {
    const used = new Set();
    holes.forEach(h => h.forEach(c => { if (c !== null) used.add(c); }));
    boardKnown.forEach(c => used.add(c));
    const deck = [];
    for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
    const nb = 5 - boardKnown.length;
    let need = nb;
    holes.forEach(h => h.forEach(c => { if (c === null) need++; }));
    if (need === 0) trials = 1;
    const win = new Array(n).fill(0), tie = new Array(n).fill(0), eqv = new Array(n).fill(0);
    const seven = new Array(7), sc = new Array(n);
    for (let t = 0; t < trials; t++) {
      for (let j = 0; j < need; j++) {
        const r = j + Math.floor(Math.random() * (deck.length - j));
        const tmp = deck[j]; deck[j] = deck[r]; deck[r] = tmp;
      }
      for (let k = 0; k < 5; k++) seven[2 + k] = k < boardKnown.length ? boardKnown[k] : deck[k - boardKnown.length];
      let di = nb, best = -1, cnt = 0;
      for (let p = 0; p < n; p++) {
        for (let q = 0; q < 2; q++) { const c = holes[p][q]; seven[q] = c !== null ? c : deck[di++]; }
        const s = evalHand(seven);
        sc[p] = s;
        if (s > best) { best = s; cnt = 1; } else if (s === best) cnt++;
      }
      for (let p = 0; p < n; p++) {
        if (sc[p] !== best) continue;
        if (cnt === 1) { win[p]++; eqv[p] += 1; } else { tie[p]++; eqv[p] += 1 / cnt; }
      }
    }
    return { win: win.map(x => x / trials), tie: tie.map(x => x / trials), eq: eqv.map(x => x / trials) };
  }

  // ---- hand names, decoded from the evalHand score
  const RANK_ONE = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
  const RANK_MANY = ['twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];
  const category = score => Math.floor(score / B5);
  const CATEGORY_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  function digits(score) { let v = score % B5; const d = []; for (let i = 0; i < 5; i++) { d.unshift(v % 13); v = Math.floor(v / 13); } return d; }
  function nameOfScore(score) {
    const c = category(score), d = digits(score);
    switch (c) {
      case 0: return 'High card, ' + RANK_ONE[d[0]];
      case 1: return 'Pair of ' + RANK_MANY[d[0]];
      case 2: return 'Two pair, ' + RANK_MANY[d[0]] + ' and ' + RANK_MANY[d[1]];
      case 3: return 'Three of a kind, ' + RANK_MANY[d[0]];
      case 4: return 'Straight, ' + RANK_ONE[d[4]] + ' high';
      case 5: return 'Flush, ' + RANK_ONE[d[0]] + ' high';
      case 6: return 'Full house, ' + RANK_MANY[d[0]] + ' full of ' + RANK_MANY[d[1]];
      case 7: return 'Four of a kind, ' + RANK_MANY[d[0]];
      default: return d[4] === 12 ? 'Royal flush' : 'Straight flush, ' + RANK_ONE[d[4]] + ' high';
    }
  }
  const handName = cards => nameOfScore(evalHand(cards));
  // Names for several shown hands on one board. When two hands have the same name but one wins on a kicker,
  // say which card decides: "Two pair, jacks and fours, ten kicker" against "..., seven kicker".
  const KICKERS = { 0: [1, 2, 3, 4], 1: [1, 2, 3], 2: [2], 3: [1, 2], 5: [1, 2, 3, 4], 7: [1] };
  function namesFor(hands, board) {
    const sc = {}, out = {};
    Object.keys(hands).forEach(k => { sc[k] = evalHand(hands[k].concat(board)); out[k] = nameOfScore(sc[k]); });
    const base = Object.assign({}, out);
    Object.keys(sc).forEach(k => {
      const same = Object.keys(sc).filter(j => j !== k && base[j] === base[k] && sc[j] !== sc[k]);
      if (!same.length) return;
      const idx = KICKERS[category(sc[k])] || [];
      const d = digits(sc[k]);
      const i = idx.find(i => same.some(j => digits(sc[j])[i] !== d[i]));
      if (i !== undefined) out[k] += ', ' + RANK_ONE[d[i]] + ' kicker';
    });
    return out;
  }

  // All-in run-out with every hand known. Flop or turn: every remaining board is checked, so the numbers are exact and the
  // same on every phone. Preflop: 20,000 boards from a random generator seeded with the cards, so every phone agrees too.
  // Returns { eq: [share of the pot per player, ties split], exact, outs }. outs[p] = the next cards (turn after the flop,
  // river after the turn) that win or split for player p (turn: give them the best hand) when p is behind now; ahead[p] = best hand now.
  function seeded(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
  function runout(holes, board, dead) {
    dead = Array.isArray(dead) ? dead : [];
    const n = holes.length, used = new Set(board.concat(dead));
    holes.forEach(h => h.forEach(c => used.add(c)));
    const deck = [];
    for (let c = 0; c < 52; c++) if (!used.has(c)) deck.push(c);
    const eq = new Array(n).fill(0), seven = new Array(7), sc = new Array(n);
    const score = full => {               // shares of one complete board
      let best = -1, cnt = 0;
      for (let p = 0; p < n; p++) {
        seven[0] = holes[p][0]; seven[1] = holes[p][1];
        for (let k = 0; k < 5; k++) seven[2 + k] = full[k];
        sc[p] = evalHand(seven);
        if (sc[p] > best) { best = sc[p]; cnt = 1; } else if (sc[p] === best) cnt++;
      }
      const sh = new Array(n).fill(0);
      for (let p = 0; p < n; p++) if (sc[p] === best) sh[p] = 1 / cnt;
      return sh;
    };
    const add = (acc, sh, w) => { for (let p = 0; p < n; p++) acc[p] += sh[p] * w; };
    if (board.length >= 5) { add(eq, score(board), 1); return { eq, exact: true, outs: null }; }
    if (board.length === 0) {
      const seed = dead.reduce((a, c) => a * 53 + c, holes.reduce((a, h) => a * 53 + h[0] * 52 + h[1], 7)) % 2147483647;
      const rnd = seeded(seed), T = 20000, full = new Array(5);
      for (let t = 0; t < T; t++) {
        for (let j = 0; j < 5; j++) { const r = j + Math.floor(rnd() * (deck.length - j)); const tmp = deck[j]; deck[j] = deck[r]; deck[r] = tmp; full[j] = deck[j]; }
        add(eq, score(full), 1 / T);
      }
      return { eq, exact: false, outs: null };
    }
    // now: who is ahead on the board as it is (only for the outs)
    const nowBest = () => { let best = -1; const s = holes.map(h => evalHand(h.concat(board))); s.forEach(v => { if (v > best) best = v; }); return s.map(v => v === best); };
    const aheadNow = nowBest();
    const outs = holes.map(() => []);
    if (board.length === 4) {
      for (const c of deck) {
        const sh = score(board.concat(c));
        add(eq, sh, 1 / deck.length);
        for (let p = 0; p < n; p++) if (!aheadNow[p] && sh[p] > 0) outs[p].push(c);
      }
      return { eq, exact: true, outs, ahead: aheadNow };
    }
    // flop: every turn and river (both orders are the same board, so pairs i < j)
    const pairs = deck.length * (deck.length - 1) / 2;
    for (let i = 0; i < deck.length; i++) for (let j = i + 1; j < deck.length; j++) add(eq, score(board.concat(deck[i], deck[j])), 1 / pairs);
    // a turn card is an out for a player behind now when it gives them the best hand (or a share of it)
    for (const c of deck) {
      const six = holes.map(h => evalHand(h.concat(board, c))), best = Math.max(...six);
      for (let p = 0; p < n; p++) if (!aheadNow[p] && six[p] === best) outs[p].push(c);
    }
    return { eq, exact: true, outs, ahead: aheadNow };
  }

  return { RANKS, SUITS, cardName, isRed, evalHand, simulate, runout, handName, nameOfScore, namesFor, category, CATEGORY_NAMES };
});


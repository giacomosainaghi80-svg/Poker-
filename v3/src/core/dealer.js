/*
 * The dealer for "dealt cards" games: runs only on the phone that deals the hand (normally the host's).
 * Pure logic, no DOM, no network. It shuffles with the browser's secure random generator, keeps the deck, and builds
 *   - the startHand payload: a fingerprint of every card (see the engine), so every phone can check the cards later,
 *   - each player's private record (their two cards and the secret salts), written to private/<gid>/<uid>,
 *   - the board and the all-in reveals, which are normal events checked against the fingerprints.
 *
 *   const p = PokerDealer.prepare(state)      // before dealing: { json (for startHand), deck (keep it on this phone) }
 *   PokerDealer.matches(deck, state.hand)     // is this the deck of the hand in progress?
 *   PokerDealer.privateFor(deck, seat)        // string for private/<gid>/<uid>
 *   PokerDealer.boardJson(deck, have)         // next board cards after `have` cards are out (flop = 3, then 1 and 1)
 *   PokerDealer.showJson(deck, seat)          // a player's cards for a `show` event
 *   PokerDealer.parsePrivate(str)             // { h: hand no, s: seat, c: [card, card], k: [salt, salt] } or null
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine'));
  else root.PokerDealer = factory(root.PokerEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  function rng() {
    const c = (typeof globalThis !== 'undefined' && globalThis.crypto) || (typeof self !== 'undefined' && self.crypto);
    if (!c || !c.getRandomValues) throw new Error('no secure random generator available');
    return c;
  }
  // Uniform whole number 0..n-1 (rejection sampling, so no card is more likely than another).
  function randInt(n) {
    const limit = Math.floor(4294967296 / n) * n, a = new Uint32Array(1);
    for (;;) { rng().getRandomValues(a); if (a[0] < limit) return a[0] % n; }
  }
  function hex(bytes) {
    const a = new Uint8Array(bytes);
    rng().getRandomValues(a);
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  }
  // Fisher-Yates shuffle of the 52 cards (card id = rank*4 + suit, as in the odds module).
  function shuffle() {
    const d = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = randInt(i + 1); const t = d[i]; d[i] = d[j]; d[j] = t; }
    return d;
  }

  function prepare(st) {
    const seats = E.seatsForNextHand(st);
    if (seats.length < 2) return null;
    const deck = shuffle();
    let k = 0;
    const hole = {}, holeSalts = {};
    seats.forEach(s => { hole[s] = [deck[k++]]; });                  // one card each, twice round, like a real dealer
    seats.forEach(s => { hole[s].push(deck[k++]); holeSalts[s] = [hex(16), hex(16)]; });
    const board = deck.slice(k, k + 5), boardSalts = board.map(() => hex(16));
    k += 5;
    const run2 = st.runTwiceAllowed ? deck.slice(k, k + 5) : null;
    const run2Salts = run2 ? run2.map(() => hex(16)) : null;
    const commit = { h: {}, b: board.map((c, i) => E.cardFp(c, boardSalts[i])) };
    if (run2) commit.r = run2.map((c, i) => E.cardFp(c, run2Salts[i]));
    seats.forEach(s => { commit.h[s] = hole[s].map((c, i) => E.cardFp(c, holeSalts[s][i])); });
    return { json: JSON.stringify(commit), deck: { hand: st.handNo + 1, hole, holeSalts, board, boardSalts, run2, run2Salts, commit } };
  }

  const matches = (deck, h) => !!(deck && h && h.commit && deck.hand === h.no && JSON.stringify(deck.commit) === JSON.stringify(h.commit));
  const privateFor = (deck, seat) => JSON.stringify({ h: deck.hand, s: seat, c: deck.hole[seat], k: deck.holeSalts[seat] });
  function boardJson(deck, have, run) {
    const n = have === 0 ? 3 : 1;
    const cards = run === 1 ? deck.run2 : deck.board;
    const salts = run === 1 ? deck.run2Salts : deck.boardSalts;
    if (!cards || !salts) return null;
    return JSON.stringify({ run: run || 0, c: cards.slice(have, have + n), s: salts.slice(have, have + n) });
  }
  const showJson = (deck, seat) => JSON.stringify({ c: deck.hole[seat], s: deck.holeSalts[seat] });
  function parsePrivate(str) {
    if (typeof str !== 'string') return null;
    let o;
    try { o = JSON.parse(str); } catch (e) { return null; }
    if (!o || !Number.isInteger(o.h) || !Number.isInteger(o.s) || !Array.isArray(o.c) || !Array.isArray(o.k) || o.c.length !== 2 || o.k.length !== 2) return null;
    return o;
  }

  return { shuffle, prepare, matches, privateFor, boardJson, showJson, parsePrivate, randInt };
});


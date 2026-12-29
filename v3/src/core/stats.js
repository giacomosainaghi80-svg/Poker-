/*
 * Statistics for a game, computed from the engine's list of effective events (no extra data entry needed).
 * Pure functions, no DOM. Works for both the single-phone and the multi-phone game.
 *
 *   const r = PokerEngine.replay(events);
 *   const stats = PokerStats.compute(r.init, r.effective);
 *   stats.players[seat]   per-player numbers (see blank())
 *   stats.hands           hand history (for replaying a hand action by action)
 *   stats.series[seat]    chips after every hand (for the chart)
 *   PokerStats.awards(stats), PokerStats.settlement(entries)
 *
 * Definitions (poker tracker conventions):
 *   VPIP  hands where the player voluntarily put chips in before the flop (call/bet/raise/all-in; posting a blind or checking the big blind does not count)
 *   PFR   hands where the player raised before the flop
 *   3-bet raising when exactly one raise has been made before the flop
 *   Aggression factor = (bets + raises) / calls, all streets (all-in counts as a raise if it raises, otherwise as a call)
 *   WTSD  showdowns / hands where the player saw the flop;  W$SD  showdowns won / showdowns
 *   bb/100 net result in big blinds per 100 hands dealt
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine'));
  else root.PokerStats = factory(root.PokerEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  const STREETS = ['preflop', 'flop', 'turn', 'river'];

  function blank() {
    return {
      name: '', hands: 0, wins: 0, net: 0, bbNet: 0, biggestWin: 0, biggestLoss: 0,
      vpipHands: 0, pfrHands: 0, threeBetOpp: 0, threeBet: 0, foldedPreflop: 0,
      bets: 0, raises: 0, calls: 0, checks: 0, folds: 0, allInActions: 0, timeouts: 0,
      facing: 0, foldedFacing: 0,
      sawFlop: 0, showdowns: 0, showdownWins: 0,
      allInHands: 0, allInWins: 0,
      decisionMs: 0, decisions: 0, slowestMs: 0,
      byPosition: { BTN: { hands: 0, bb: 0 }, SB: { hands: 0, bb: 0 }, BB: { hands: 0, bb: 0 }, other: { hands: 0, bb: 0 } },
      byStreet: Object.fromEntries(STREETS.map(street => [street, { bets: 0, raises: 0, calls: 0, checks: 0, folds: 0 }])),
    };
  }

  function compute(init, effective) {
    let st = E.createGame(init);
    const P = {}, series = {}, hands = [];
    const get = seat => P[seat] || (P[seat] = blank());
    const nameOf = seat => (st.players[seat] && st.players[seat].name) || P[seat] && P[seat].name || ('Seat ' + (seat + 1));
    let cur = null;

    for (const ev of effective) {
      const before = st;
      const r = E.apply(st, ev);
      if (r.error) continue;   // cannot happen for effective events; be safe
      st = r.state;

      if (ev.type === 'arrange') {
        // seats were renumbered: move each player's numbers and chart line to their new seat
        let order = null;
        try { order = JSON.parse(ev.json); } catch (e) { /* the engine accepted it, so it parses */ }
        if (Array.isArray(order)) {
          const oldP = Object.assign({}, P), oldS = Object.assign({}, series);
          Object.keys(P).forEach(k => delete P[k]); Object.keys(series).forEach(k => delete series[k]);
          const moved = new Set();
          order.forEach((old, i) => { if (oldP[old]) P[i] = oldP[old]; if (oldS[old]) series[i] = oldS[old]; moved.add(String(old)); });
          let spare = order.length;                       // players no longer seated keep their numbers under a free key
          Object.keys(oldP).forEach(k => { if (!moved.has(k)) { while (P[spare]) spare++; P[spare] = oldP[k]; if (oldS[k]) series[spare] = oldS[k]; } });
        }
      } else if (ev.type === 'startHand' && st.hand) {
        const h = st.hand;
        cur = {
          no: h.no, t: Number.isFinite(ev.t) ? ev.t : null, button: h.button, sbSeat: h.sbSeat, bbSeat: h.bbSeat, straddleSeat: h.straddleSeat, straddleAmount: h.straddleAmount || 0, sb: h.sb, bb: h.bb,
          players: h.order.map(s => ({ seat: s, name: st.players[s].name, start: h.seats[s].start })),
          actions: [], preRaises: 0, preRaiser: null, vpip: {}, pfr: {}, foldStreet: {}, maxStreet: 0, result: null,
        };
        h.order.forEach(s => { get(s).name = st.players[s].name; });
      } else if ((ev.type === 'action' || ev.type === 'timeout') && before.hand && cur) {
        const h = before.hand, seat = ev.seat;
        const L = E.legalActions(before, seat);
        if (L.canAct) {
          let kind = ev.type === 'timeout' ? (L.canCheck ? 'check' : 'fold') : ev.kind;
          const raises = kind === 'bet' || kind === 'raise' || (kind === 'allin' && L.maxTo > h.currentBet);
          const p = get(seat);
          const dt = (Number.isFinite(ev.t) && Number.isFinite(h.turnStart)) ? Math.max(0, ev.t - h.turnStart) : null;
          if (dt !== null && ev.type !== 'timeout') { p.decisionMs += dt; p.decisions++; p.slowestMs = Math.max(p.slowestMs, dt); }
          if (ev.type === 'timeout') p.timeouts++;
          if (L.toCall > 0) { p.facing++; if (kind === 'fold') p.foldedFacing++; }
          if (kind === 'fold') { p.folds++; cur.foldStreet[seat] = h.street; }
          else if (kind === 'check') p.checks++;
          else if (raises) { if (kind === 'bet') p.bets++; else p.raises++; if (kind === 'allin') p.allInActions++; }
          else { p.calls++; if (kind === 'allin') p.allInActions++; }
          const streetStats = p.byStreet[STREETS[h.street]];
          if (kind === 'fold') streetStats.folds++;
          else if (kind === 'check') streetStats.checks++;
          else if (raises) { if (kind === 'bet') streetStats.bets++; else streetStats.raises++; }
          else streetStats.calls++;
          if (h.street === 0) {
            if (kind === 'call' || raises) cur.vpip[seat] = true;
            if (raises) cur.pfr[seat] = true;
            if (cur.preRaises === 1 && seat !== cur.preRaiser) { p.threeBetOpp++; if (raises) p.threeBet++; }
            if (raises) { cur.preRaises++; if (cur.preRaiser === null) cur.preRaiser = seat; }
          }
          cur.maxStreet = Math.max(cur.maxStreet, h.street);
          cur.actions.push({
            seat, name: nameOf(seat), street: STREETS[h.street], kind: raises && kind === 'allin' ? 'allin (raise)' : kind,
            amount: kind === 'call' ? h.seats[seat].bet + L.callAmount : (kind === 'bet' || kind === 'raise') ? ev.amount : kind === 'allin' ? L.maxTo : 0,   // street total, as shown on the table
            toCall: L.toCall, potBefore: E.potTotal(h), seconds: dt === null ? null : Math.round(dt / 100) / 10, timeout: ev.type === 'timeout',
          });
        }
      }

      if (ev.type === 'show' && !before.hand && hands.length && st.lastResult && st.lastResult.hand === hands[hands.length - 1].no) {
        const last = hands[hands.length - 1];                         // dealt cards: the winner showed after the hand
        last.cards = Object.assign({}, st.lastResult.cards); last.names = Object.assign({}, st.lastResult.names);
      }
      if (before.hand && !st.hand && cur && st.lastResult && st.lastResult.kind === 'void') {
        const res = st.lastResult;                                    // a cancelled hand: listed, but counts for nobody
        hands.push({ no: cur.no, t: cur.t, button: cur.button, dealer: (cur.players.find(p => p.seat === cur.button) || {}).name || '', pot: 0, sb: cur.sb, bb: cur.bb, sbSeat: cur.sbSeat, bbSeat: cur.bbSeat, straddleSeat: cur.straddleSeat, straddleAmount: cur.straddleAmount || 0,
          players: cur.players, actions: cur.actions, kind: 'void', net: res.net, pots: [], winner: null, seats: res.info.seats, board: res.board || null, cards: {}, names: {} });
        cur = null;
      } else if (before.hand && !st.hand && cur && st.lastResult) {
        const res = st.lastResult, info = res.info;
        cur.maxStreet = Math.max(cur.maxStreet, info.street);
        const seenFlop = seat => info.seats[seat] && !(cur.foldStreet[seat] === 0) && (res.kind === 'showdown' || cur.maxStreet >= 1);
        info.order.forEach(seat => {
          const p = get(seat), net = res.net[seat] || 0;
          p.hands++;
          p.net += net;
          p.bbNet += net / info.bb;
          if (net > 0) p.wins++;
          p.biggestWin = Math.max(p.biggestWin, net);
          p.biggestLoss = Math.min(p.biggestLoss, net);
          if (cur.vpip[seat]) p.vpipHands++;
          if (cur.pfr[seat]) p.pfrHands++;
          if (cur.foldStreet[seat] === 0) p.foldedPreflop++;
          if (seenFlop(seat)) p.sawFlop++;
          if (res.kind === 'showdown' && !info.seats[seat].folded) { p.showdowns++; if (net > 0) p.showdownWins++; }
          if (info.seats[seat].allIn) { p.allInHands++; if (net > 0) p.allInWins++; }
          const pos = seat === info.button ? 'BTN' : seat === info.sbSeat ? 'SB' : seat === info.bbSeat ? 'BB' : 'other';
          p.byPosition[pos].hands++; p.byPosition[pos].bb += net / info.bb;
        });
        // chips after the hand, for the chart
        st.players.forEach(pl => {
          if (pl.status === 'empty') return;
          (series[pl.seat] = series[pl.seat] || []).push({ hand: res.hand, chips: pl.chips });
        });
        const pot = Object.values(info.seats).reduce((a, x) => a + x.total, 0);
        const dealer = (cur.players.find(p => p.seat === cur.button) || {}).name || '';
        hands.push({
          no: cur.no, t: cur.t, button: cur.button, dealer, pot, sb: cur.sb, bb: cur.bb, sbSeat: cur.sbSeat, bbSeat: cur.bbSeat, straddleSeat: cur.straddleSeat, straddleAmount: cur.straddleAmount || 0, players: cur.players, actions: cur.actions,
          kind: res.kind, net: res.net, pots: res.pots || [], winner: res.winner === undefined ? null : res.winner, seats: info.seats,
          board: res.board || null, boards: res.boards ? res.boards.map(board => board.slice()) : null, runTwice: !!res.runTwice,
          cards: res.cards ? Object.assign({}, res.cards) : null, names: res.names ? Object.assign({}, res.names) : null,
          boardNames: res.boardNames ? res.boardNames.map(names => Object.assign({}, names)) : null,
        });
        cur = null;
      }
    }

    // per-player ledger from the final state (current chips, total bought in, departed players)
    // a hand still running when the table closes does not count: everyone gets back what they put in it
    // during a hand the players' stacks are still the stacks from before it (the engine settles at the end), so nothing is added back
    const back = () => 0;
    // chips taken off at a chip reset (cashOut) still count: Chips = chips now + chips set aside
    const ledger = st.players.filter(p => p.status !== 'empty').map(p => ({ seat: p.seat, name: p.name, buyIn: p.buyIn, chips: p.chips + back(p.seat) + (p.cashOut || 0), net: p.chips + back(p.seat) + (p.cashOut || 0) + (p.paidOut || 0) - p.buyIn, left: p.status === 'left', setAside: p.cashOut || 0, paidOut: p.paidOut || 0 }))
      .concat((st.departed || []).map(d => ({ seat: null, name: d.name, buyIn: d.buyIn, chips: d.chips + (d.cashOut || 0), net: d.chips + (d.cashOut || 0) + (d.paidOut || 0) - d.buyIn, left: true, setAside: d.cashOut || 0, paidOut: d.paidOut || 0 })));

    const players = {};
    Object.keys(P).forEach(seat => {
      const p = P[seat];
      players[seat] = Object.assign({}, p, {
        seat: Number(seat),
        vpip: pct(p.vpipHands, p.hands), pfr: pct(p.pfrHands, p.hands), threeBetPct: pct(p.threeBet, p.threeBetOpp),
        foldToBet: pct(p.foldedFacing, p.facing), foldPreflopPct: pct(p.foldedPreflop, p.hands), winRate: pct(p.wins, p.hands),
        aggFactor: p.calls > 0 ? Math.round((p.bets + p.raises) / p.calls * 100) / 100 : null,
        wtsd: pct(p.showdowns, p.sawFlop), wsd: pct(p.showdownWins, p.showdowns),
        bbPer100: p.hands ? Math.round(p.bbNet / p.hands * 10000) / 100 : null,
        avgDecisionSec: p.decisions ? Math.round(p.decisionMs / p.decisions / 100) / 10 : null,
        slowestSec: p.decisions ? Math.round(p.slowestMs / 100) / 10 : null,
        allInWinPct: pct(p.allInWins, p.allInHands),
      });
    });
    const played = hands.filter(h => h.kind !== 'void').length;
    return { players, hands, series, ledger, handsPlayed: played, payouts: st.payouts || [] };
  }

  function pct(a, b) { return b > 0 ? Math.round(a / b * 1000) / 10 : null; }

  // Fun awards (each needs a minimum sample so tiny numbers do not win).
  function awards(stats) {
    const list = Object.values(stats.players);
    const out = [];
    const best = (key, title, pick, detail, minHands) => {
      const pool = list.filter(p => p.hands >= (minHands || 5));
      if (!pool.length) return;
      const w = pool.reduce((a, b) => (pick(b) > pick(a) ? b : a));
      if (pick(w) === null || pick(w) === undefined || (key !== 'comeback' && pick(w) <= 0 && key !== 'rock')) return;
      out.push({ key, title, seat: w.seat, name: w.name, detail: detail(w) });
    };
    best('biggestPot', 'Biggest pot won', p => p.biggestWin, p => 'won ' + Number(p.biggestWin).toLocaleString('en-US') + ' in one hand', 1);
    best('aggressive', 'Most aggressive', p => (p.bets + p.raises + p.calls >= 8 && p.aggFactor !== null ? p.aggFactor : -1), p => 'aggression factor ' + p.aggFactor, 5);
    best('rock', 'The rock (folds the most)', p => (p.foldPreflopPct === null ? -1 : p.foldPreflopPct), p => 'folded before the flop ' + p.foldPreflopPct + '% of hands', 8);
    best('station', 'Calling station', p => (p.vpip === null || p.pfr === null ? -1 : p.vpip - p.pfr), p => 'plays ' + p.vpip + '% of hands but raises only ' + p.pfr + '%', 8);
    best('allIns', 'Most all-ins', p => p.allInHands, p => p.allInHands + ' all-in hands', 3);
    best('comeback', 'Best comeback', p => comebackOf(stats.series[p.seat]), p => 'came back by ' + comebackOf(stats.series[p.seat]) + ' chips from their low point', 5);
    const timed = list.filter(p => p.decisions >= 5);
    if (timed.length) {
      const fast = timed.reduce((a, b) => (b.avgDecisionSec < a.avgDecisionSec ? b : a));
      const slow = timed.reduce((a, b) => (b.avgDecisionSec > a.avgDecisionSec ? b : a));
      out.push({ key: 'fastest', title: 'Quickest decisions', seat: fast.seat, name: fast.name, detail: fast.avgDecisionSec + ' s on average' });
      if (slow.seat !== fast.seat) out.push({ key: 'slowest', title: 'Takes their time', seat: slow.seat, name: slow.name, detail: slow.avgDecisionSec + ' s on average' });
    }
    return out;
  }

  function comebackOf(points) {
    if (!points || !points.length) return 0;
    let low = Infinity;
    for (const p of points) low = Math.min(low, p.chips);
    return Math.max(0, points[points.length - 1].chips - low);
  }

  // Lines with the same name (a player left and came back, or a new player took the name) are one person when paying.
  function mergeByName(entries, key) {
    const by = new Map();
    entries.forEach(e => { by.set(e.name, (by.get(e.name) || 0) + e[key]); });
    return [...by.keys()].map(name => ({ name, [key]: by.get(name) }));
  }
  // Each line's result in whole cents. Rounding each line on its own can leave the total a cent off, so the cents are
  // shared by largest remainder: everyone is within a cent of the exact value and the total is exact (0 when the chips add up).
  // m = { chips, amount }: that many chips are worth that much money.
  function moneyCents(entries, m) {
    const exact = entries.map(e => Math.round(e.net * m.amount * 100 / m.chips * 1e6) / 1e6);
    const base = exact.map(Math.floor);
    let left = Math.round(exact.reduce((a, x) => a + x, 0)) - base.reduce((a, x) => a + x, 0);
    const order = exact.map((x, i) => i).sort((i, j) => (exact[j] - base[j]) - (exact[i] - base[i]) || i - j);
    for (let k = 0; left > 0 && k < order.length; k++, left--) base[order[k]]++;
    return entries.map((e, i) => Object.assign({}, e, { cents: base[i] + 0 }));   // + 0 turns -0 into 0
  }
  // greedy: the biggest debt pays the biggest credit, which keeps the transfers few
  function greedy(list, key) {
    const debtors = list.filter(e => e[key] < 0).map(e => ({ name: e.name, amt: -e[key] })).sort((a, b) => b.amt - a.amt || (a.name < b.name ? -1 : 1));
    const creditors = list.filter(e => e[key] > 0).map(e => ({ name: e.name, amt: e[key] })).sort((a, b) => b.amt - a.amt || (a.name < b.name ? -1 : 1));
    const out = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const x = Math.min(debtors[i].amt, creditors[j].amt);
      if (x > 0) out.push({ from: debtors[i].name, to: creditors[j].name, amount: x });
      debtors[i].amt -= x; creditors[j].amt -= x;
      if (debtors[i].amt === 0) i++;
      if (creditors[j].amt === 0) j++;
    }
    return out;
  }
  // Who pays whom in money: whole cents, and every person ends at exactly their result in money.
  // The cash box (everyone pays their buy-ins into it; cash-outs come out of it). Returns whole cents:
  // paidIn, paidOut, box (in it now) and endPay: what the box pays each person for the chips they still have,
  // shared so it adds up exactly to what is in the box.
  function boxPlan(ledger, payouts, m) {
    const c = x => Math.round(x * m.amount * 100 / m.chips);
    const merged = mergeByName(ledger.map(l => ({ name: l.name, chips: l.chips })), 'chips');
    const paidIn = c(ledger.reduce((a, l) => a + l.buyIn, 0)), out = (payouts || []).map(p => Object.assign({}, p, { cents: c(p.chips) }));
    const paidOut = out.reduce((a, p) => a + p.cents, 0), box = paidIn - paidOut;
    const exact = merged.map(e => e.chips * m.amount * 100 / m.chips), base = exact.map(Math.floor);
    let left = box - base.reduce((a, x) => a + x, 0);
    const order = exact.map((x, i) => i).sort((i, j) => (exact[j] - base[j]) - (exact[i] - base[i]) || i - j);
    for (let k = 0; left > 0 && k < order.length * 2; k++, left--) base[order[k % order.length]]++;
    for (let k = 0; left < 0 && k < order.length * 2; k++, left++) base[order[order.length - 1 - (k % order.length)]]--;
    return { paidIn, paidOut, box, payouts: out, endPay: merged.map((e, i) => ({ name: e.name, chips: e.chips, cents: base[i] + 0 })) };
  }
  function settlementCents(entries, m) {
    const merged = mergeByName(moneyCents(entries, m), 'cents');
    return greedy(merged, 'cents').map(t => ({ from: t.from, to: t.to, cents: t.amount }));
  }

  // Who pays whom, with few transfers. entries: [{name, net}] (net = chips now - bought in); amounts are whole chips.
  function settlement(entries) {
    return greedy(mergeByName(entries, 'net'), 'net');
  }
  return { compute, awards, settlement, moneyCents, settlementCents, boxPlan };
});


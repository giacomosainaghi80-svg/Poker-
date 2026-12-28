export const demoTable = {
  tableCode: 'NIGHT',
  handNumber: 18,
  blinds: { small: 10, big: 20 },
  street: 'turn',
  pot: 460,
  sidePots: [],
  board: ['8s', 'Jd', '2c', '4h', null],
  hero: {
    seat: 0,
    name: 'You',
    stack: 1120,
    cards: ['Ac', 'Qc'],
    hand: 'Ace-high · nut-flush draw',
    position: 'Button',
  },
  players: [
    { seat: 0, name: 'You', stack: 1120, state: 'Your turn', bet: 0, hero: true },
    { seat: 1, name: 'Anna', stack: 1240, state: 'Bet 80', bet: 80, turn: true },
    { seat: 2, name: 'Luca', stack: 760, state: 'Called 80', bet: 80 },
    { seat: 3, name: 'Mia', stack: 540, state: 'Folded', bet: 0, folded: true },
    { seat: 4, name: 'Paul', stack: 980, state: 'Waiting', bet: 0 },
    { seat: 5, name: 'Sara', stack: 1470, state: 'Folded', bet: 0, folded: true, dealer: false },
  ],
  decision: {
    toCall: 80,
    potAfterCall: 540,
    callOdds: '12.9%',
    minRaise: 160,
    maxRaise: 1120,
    clock: 26,
  },
  lastAction: 'Anna bet 80 · Luca called',
};

export const allInDemo = {
  pot: 2480,
  board: ['8s', 'Jd', '2c', '4h', 'Qh'],
  moment: 'Rivered',
  description: 'Anna had 18% equity and found one of her eight winning river cards.',
  players: [
    { name: 'Anna', cards: ['Qd', 'Qs'], equity: 18, hand: 'Overpair on the turn', winner: true },
    { name: 'Luca', cards: ['Js', '8d'], equity: 82, hand: 'Two pair, jacks and eights' },
  ],
};

export const demoStats = {
  player: 'You',
  session: 'Tonight · 3 h 12 min',
  metrics: [
    ['+620', 'Net chips'],
    ['38%', 'VPIP · entered voluntarily'],
    ['24%', 'PFR · raised before flop'],
    ['11%', 'Three-bet'],
    ['43%', 'Went to showdown'],
    ['60%', 'Won at showdown'],
    ['+194/h', 'Hourly result'],
    ['2,480', 'Biggest pot won'],
    ['27', 'Hands played'],
  ],
  hands: [
    { number: 18, title: 'Ace-high flush draw', detail: 'Called turn · folded river', net: -80, cards: ['Ac', 'Qc'] },
    { number: 17, title: 'Three of a kind, queens', detail: 'All-in on turn · won 2,480', net: 1240, cards: ['Qd', 'Qs'], marked: true },
    { number: 16, title: 'Two pair, jacks and fours', detail: 'Showdown · lost to a straight', net: -360, cards: ['Jh', '4s'] },
    { number: 15, title: 'Uncontested', detail: 'Raised flop · everyone folded', net: 120, cards: ['9c', '8c'] },
  ],
};

export const demoHistory = {
  number: 17,
  title: 'Anna won 2,480 with three of a kind, queens',
  board: ['8s', 'Jd', '2c', '4h', 'Qh'],
  timeline: [
    ['Preflop', 'Anna raised to 60', 'Pot 90'],
    ['Preflop', 'Luca called 60', 'Pot 150'],
    ['Flop', 'Anna bet 100', 'Pot 250'],
    ['Flop', 'Luca raised to 320', 'Pot 570'],
    ['Flop', 'Anna called 220', 'Pot 790'],
    ['Turn', 'Anna checked', 'Pot 790'],
    ['Turn', 'Luca went all-in for 845', 'Pot 1,635'],
    ['Turn', 'Anna called 845', 'Pot 2,480'],
    ['River', 'Q♥', 'Anna made three of a kind'],
    ['Result', 'Anna won 2,480', 'Luca lost with two pair'],
  ],
};

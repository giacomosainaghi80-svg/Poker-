import './register-sw.js';
import { allInDemo, demoHistory, demoStats, demoTable } from './demo-state.js';
import { cardHtml, escapeHtml, formatChips, icon } from './lib.js';
import { showAllIn } from './all-in-show.js';

const app = document.querySelector('#app');
const overlayRoot = document.querySelector('#overlay-root');

const DESIGNS = new Set(['balanced', 'table', 'action']);
const savedDesign = localStorage.getItem('pokerV3TestPrototypeDesign');

const state = {
  screen: 'home',
  tableMode: 'dealt',
  design: DESIGNS.has(savedDesign) ? savedDesign : 'balanced',
  acting: true,
  preAction: null,
  lastAction: demoTable.lastAction,
  railApproved: false,
};

function buttonIcon(name, label, id) {
  return `<button class="icon-button" id="${id}" type="button" aria-label="${escapeHtml(label)}">${icon(name)}</button>`;
}

function navigate(screen) {
  state.screen = screen;
  closeSheet();
  render();
}

function setDesign(design) {
  if (!DESIGNS.has(design)) return;
  state.design = design;
  localStorage.setItem('pokerV3TestPrototypeDesign', design);
  closeSheet();
  render();
}

function bind(id, event, handler) {
  document.querySelector(id)?.addEventListener(event, handler);
}

function actionToken() {
  return [demoTable.handNumber, demoTable.street, demoTable.decision.toCall, state.acting].join(':');
}

function lockPokerActions() {
  document.querySelectorAll('[data-poker-action]').forEach((button) => {
    button.disabled = true;
    button.setAttribute('aria-disabled', 'true');
  });
}

function bindPokerAction(selector, handler, { lock = true } = {}) {
  const button = document.querySelector(selector);
  if (!button) return;
  const renderedToken = actionToken();
  let pressedToken = null;
  button.dataset.pokerAction = 'true';
  button.disabled = true;
  button.setAttribute('aria-disabled', 'true');
  window.setTimeout(() => {
    if (!button.isConnected || renderedToken !== actionToken()) return;
    button.disabled = false;
    button.removeAttribute('aria-disabled');
  }, 500);
  button.addEventListener('pointerdown', () => { pressedToken = actionToken(); });
  button.addEventListener('click', (event) => {
    if (event.detail === 0) pressedToken = actionToken();
    if (pressedToken !== actionToken()) {
      showPrototypeNotice('Action changed', 'The game changed while your finger was down. Please choose the action again.');
      return;
    }
    if (lock) lockPokerActions();
    handler();
  });
}

function renderHome() {
  app.innerHTML = `
    <main class="home-screen">
      <div class="home-wrap">
        <header class="brand">
          <div class="brand-mark" aria-hidden="true">♠</div>
          <div><h1>Poker Score</h1><p>Run the game. Keep the table moving.</p></div>
        </header>
        <section class="home-heading">
          <div class="eyebrow">Start a table</div>
          <h2>What are you playing with?</h2>
          <p>V3 keeps Texas Hold’em familiar while making every decision faster and clearer.</p>
        </section>
        <section class="design-lab" aria-label="Prototype layout">
          <div class="design-lab-head"><div><span class="eyebrow">Design lab</span><strong>Choose a layout to compare</strong></div><span>Prototype only</span></div>
          <div class="design-options">
            <button class="design-option${state.design === 'balanced' ? ' selected' : ''}" data-design="balanced" type="button"><b>A</b><span><strong>Balanced</strong><small>Table, cards and actions share the screen</small></span></button>
            <button class="design-option${state.design === 'table' ? ' selected' : ''}" data-design="table" type="button"><b>B</b><span><strong>Table first</strong><small>Larger felt, board and private cards</small></span></button>
            <button class="design-option${state.design === 'action' ? ' selected' : ''}" data-design="action" type="button"><b>C</b><span><strong>Action first</strong><small>Largest decisions and strongest contrast</small></span></button>
          </div>
        </section>
        <div class="mode-list">
          <button class="mode-card" id="mode-points" type="button">
            <span class="mode-icon" aria-hidden="true">±</span>
            <span class="mode-copy"><strong>Track scores only</strong><span>Enter each player’s result after the hand. No digital betting.</span></span>
            <span class="mode-arrow" aria-hidden="true">›</span>
          </button>
          <button class="mode-card" id="mode-real" type="button">
            <span class="mode-icon" aria-hidden="true">♣</span>
            <span class="mode-copy"><strong>Real cards, digital chips</strong><span>Use your deck. Phones handle actions, pots, balances and settlement.</span></span>
            <span class="mode-arrow" aria-hidden="true">›</span>
          </button>
          <button class="mode-card" id="mode-dealt" type="button">
            <span class="mode-icon" aria-hidden="true">🂠</span>
            <span class="mode-copy"><strong>No cards or chips</strong><span>Phones deal private cards and run the complete Hold’em game.</span></span>
            <span class="mode-arrow" aria-hidden="true">›</span>
          </button>
        </div>
        <p class="home-foot"><strong>Version 3 beta</strong><span aria-hidden="true"> · </span><a href="../v2/">Open stable V2</a></p>
      </div>
    </main>
  `;

  document.querySelectorAll('[data-design]').forEach((button) => button.addEventListener('click', () => setDesign(button.dataset.design)));
  bind('#mode-points', 'click', () => showPrototypeNotice('Point tracker', 'The redesigned point tracker will follow this visual system. The first prototype focuses on the more demanding active-hand screen.'));
  bind('#mode-real', 'click', () => { state.tableMode = 'real'; state.acting = true; navigate('table'); });
  bind('#mode-dealt', 'click', () => { state.tableMode = 'dealt'; state.acting = true; navigate('table'); });
}

function playerTile(player) {
  const classes = ['player-tile'];
  if (player.turn) classes.push('turn');
  if (player.folded) classes.push('folded');
  return `
    <div class="${classes.join(' ')}" data-seat="${player.seat}">
      <div class="player-name">${escapeHtml(player.name)}${player.dealer ? '<span class="badge dealer">D</span>' : ''}</div>
      <div class="player-stack">${formatChips(player.stack)}</div>
      <div class="player-state">${escapeHtml(player.state)}</div>
      <div class="player-bet">${player.bet ? `Bet ${formatChips(player.bet)}` : ''}</div>
    </div>
  `;
}

function actionDock() {
  const d = demoTable.decision;
  if (!state.acting) {
    return `
      <section class="action-dock" aria-label="Current action">
        <div class="waiting-row">
          <div><strong>Waiting for Paul…</strong><span>${escapeHtml(state.lastAction)}</span></div>
          <span class="turn-clock">18 s</span>
        </div>
        <div class="pre-actions" aria-label="Pre-actions">
          <button class="pre-action${state.preAction === 'check-fold' ? ' selected' : ''}" data-pre="check-fold" type="button">Check / Fold</button>
          <button class="pre-action${state.preAction === 'check' ? ' selected' : ''}" data-pre="check" type="button">Check</button>
          <button class="pre-action${state.preAction === 'call-current' ? ' selected' : ''}" data-pre="call-current" type="button">Call ${formatChips(demoTable.decision.toCall)} or less</button>
        </div>
      </section>
    `;
  }

  return `
    <section class="action-dock" aria-label="Your poker actions">
      <div class="decision">
        <div class="decision-copy">
          <strong>Your turn · Call ${formatChips(d.toCall)}</strong>
          <span>Pot ${formatChips(d.potAfterCall)} after calling · ${d.callOdds} pot odds</span>
        </div>
        <span class="turn-clock">${d.clock} s</span>
      </div>
      <div class="action-grid">
        <button class="action-button fold" id="action-fold" type="button">Fold</button>
        <button class="action-button main" id="action-call" type="button">Call ${formatChips(d.toCall)}</button>
        <button class="action-button raise" id="action-raise" type="button">Raise…</button>
      </div>
    </section>
  `;
}

function renderTable() {
  const table = demoTable;
  const opponents = table.players.filter((player) => !player.hero);
  app.innerHTML = `
    <main class="hand-screen design-${escapeHtml(state.design)}">
      <header class="hand-header">
        ${buttonIcon('back', 'Back to game selection', 'table-back')}
        <div class="hand-title"><strong>Table ${escapeHtml(table.tableCode)} · Hand ${table.handNumber}</strong><span>${table.blinds.small}/${table.blinds.big} · ${state.tableMode === 'dealt' ? 'App-dealt Hold’em' : 'Real cards · digital chips'}</span></div>
        ${buttonIcon('menu', 'Table menu', 'table-menu')}
      </header>

      <section class="table-zone" aria-label="Poker table">
        <div class="felt">
          <div class="pot-cluster"><span class="pot-label">POT</span><div class="pot-value">${formatChips(table.pot)}</div><div class="pot-context">Turn · ${table.players.filter((p) => !p.folded).length} players remain</div></div>
          <div class="board" aria-label="Community cards">${table.board.map((card) => cardHtml(card)).join('')}</div>
          <div class="last-action">${escapeHtml(state.lastAction)}</div>
        </div>
        <div class="opponents players-${opponents.length}" aria-label="Other players">${opponents.map(playerTile).join('')}</div>
      </section>

      <section class="hero-zone" aria-label="Your hand">
        <div class="hero-cards">${state.tableMode === 'dealt' ? table.hero.cards.map((card) => cardHtml(card)).join('') : `${cardHtml('back')}${cardHtml('back')}`}</div>
        <div class="hero-copy"><strong>${state.tableMode === 'dealt' ? escapeHtml(table.hero.hand) : 'Your physical cards'}</strong><span>${escapeHtml(table.hero.position)} · ${state.tableMode === 'dealt' ? 'Tap cards to hide' : 'Cards stay on the table'}</span></div>
        <div class="hero-stack"><span>YOUR STACK</span><strong>${formatChips(table.hero.stack)}</strong></div>
      </section>

      ${actionDock()}
    </main>
  `;

  bind('#table-back', 'click', () => navigate('home'));
  bind('#table-menu', 'click', openTableMenu);
  bindPokerAction('#action-fold', () => completeAction('You folded'));
  bindPokerAction('#action-call', () => completeAction(`You called ${formatChips(table.decision.toCall)}`));
  bindPokerAction('#action-raise', openRaiseSheet, { lock: false });
  document.querySelectorAll('[data-pre]').forEach((button) => button.addEventListener('click', () => {
    state.preAction = state.preAction === button.dataset.pre ? null : button.dataset.pre;
    render();
  }));
}

function completeAction(description) {
  state.lastAction = description;
  state.acting = false;
  state.preAction = null;
  render();
}

function openSheet(contents, afterOpen) {
  overlayRoot.innerHTML = `<div class="scrim" id="sheet-scrim"><section class="sheet" role="dialog" aria-modal="true"><div class="sheet-handle" aria-hidden="true"></div>${contents}</section></div>`;
  overlayRoot.querySelector('#sheet-scrim')?.addEventListener('click', (event) => {
    if (event.target.id === 'sheet-scrim') closeSheet();
  });
  overlayRoot.querySelectorAll('[data-close-sheet]').forEach((button) => button.addEventListener('click', closeSheet));
  afterOpen?.();
}

function closeSheet() {
  overlayRoot.replaceChildren();
}

function sheetHeader(title, description) {
  return `<header class="sheet-header"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p></div><button class="icon-button" type="button" data-close-sheet aria-label="Close">${icon('close')}</button></header>`;
}

function openRaiseSheet() {
  const d = demoTable.decision;
  const options = [
    ['Min', d.minRaise],
    ['½ pot', 270],
    ['¾ pot', 405],
    ['Pot', 540],
  ];
  let amount = d.minRaise;
  const content = `
    ${sheetHeader('Raise', 'Choose a common size, then confirm. Custom amounts remain available.')}
    <div class="quick-sizes">${options.map(([label, value], index) => `<button class="quick-size${index === 0 ? ' selected' : ''}" data-raise="${value}" type="button">${escapeHtml(label)}<span>${formatChips(value)}</span></button>`).join('')}</div>
    <div class="amount-row"><button id="raise-minus" type="button" aria-label="Decrease raise">−</button><div class="amount-display" id="raise-amount">${formatChips(amount)}</div><button id="raise-plus" type="button" aria-label="Increase raise">+</button></div>
    <button class="gold-button full" id="raise-confirm" type="button">Raise to ${formatChips(amount)}</button>
    <div class="critical-divider"><span>All-in</span></div>
    <button class="allin-review full" id="raise-allin" type="button">Review all-in ${formatChips(d.maxRaise)}</button>
  `;

  openSheet(content, () => {
    const refresh = () => {
      overlayRoot.querySelector('#raise-amount').textContent = formatChips(amount);
      overlayRoot.querySelector('#raise-confirm').textContent = amount === d.maxRaise ? `All-in ${formatChips(amount)}` : `Raise to ${formatChips(amount)}`;
      overlayRoot.querySelectorAll('[data-raise]').forEach((button) => button.classList.toggle('selected', Number(button.dataset.raise) === amount));
    };
    overlayRoot.querySelectorAll('[data-raise]').forEach((button) => button.addEventListener('click', () => { amount = Number(button.dataset.raise); refresh(); }));
    overlayRoot.querySelector('#raise-minus')?.addEventListener('click', () => { amount = Math.max(d.minRaise, amount - demoTable.blinds.big); refresh(); });
    overlayRoot.querySelector('#raise-plus')?.addEventListener('click', () => { amount = Math.min(d.maxRaise, amount + demoTable.blinds.big); refresh(); });
    overlayRoot.querySelector('#raise-confirm')?.addEventListener('click', () => { closeSheet(); completeAction(amount === d.maxRaise ? `You went all-in for ${formatChips(amount)}` : `You raised to ${formatChips(amount)}`); });
    overlayRoot.querySelector('#raise-allin')?.addEventListener('click', openAllInConfirm);
  });
}

function openAllInConfirm() {
  const amount = demoTable.decision.maxRaise;
  openSheet(`
    ${sheetHeader('Go all-in?', `This commits your complete ${formatChips(amount)} stack. The action cannot be changed after another player acts.`)}
    <button class="danger-button full" id="confirm-allin" type="button">All-in ${formatChips(amount)}</button>
    <button class="quiet full" style="margin-top:8px" data-close-sheet type="button">Cancel</button>
  `, () => overlayRoot.querySelector('#confirm-allin')?.addEventListener('click', () => {
    closeSheet();
    state.lastAction = `You went all-in for ${formatChips(amount)}`;
    state.acting = false;
    render();
    window.setTimeout(() => showAllIn(overlayRoot, allInDemo, () => { state.lastAction = `Anna won ${formatChips(allInDemo.pot)} with three of a kind`; render(); }), 250);
  }));
}

function openTableMenu() {
  openSheet(`
    ${sheetHeader('Table menu', 'Prototype navigation and table controls. Host-only tools will live here rather than on the hand screen.')}
    <div class="menu-list">
      <button class="menu-item" id="menu-design" type="button"><strong>Compare layouts</strong><span>${state.design === 'balanced' ? 'A · Balanced' : state.design === 'table' ? 'B · Table first' : 'C · Action first'}</span></button>
      <button class="menu-item" id="menu-your-turn" type="button"><strong>Your-turn state</strong><span>Decision controls</span></button>
      <button class="menu-item" id="menu-waiting" type="button"><strong>Waiting state</strong><span>Pre-actions</span></button>
      <button class="menu-item" id="menu-allin" type="button"><strong>Preview All-in Show</strong><span>Spicy</span></button>
      <button class="menu-item" id="menu-rail" type="button"><strong>Rail Mode request</strong><span>${state.railApproved ? 'Approved' : 'Player consent'}</span></button>
      <button class="menu-item" id="menu-stats" type="button"><strong>Statistics</strong><span>Session and player</span></button>
      <button class="menu-item" id="menu-history" type="button"><strong>Hand review</strong><span>Street by street</span></button>
    </div>
  `, () => {
    overlayRoot.querySelector('#menu-design')?.addEventListener('click', openDesignSheet);
    overlayRoot.querySelector('#menu-your-turn')?.addEventListener('click', () => { state.acting = true; state.lastAction = demoTable.lastAction; closeSheet(); render(); });
    overlayRoot.querySelector('#menu-waiting')?.addEventListener('click', () => { state.acting = false; closeSheet(); render(); });
    overlayRoot.querySelector('#menu-allin')?.addEventListener('click', () => { closeSheet(); showAllIn(overlayRoot, allInDemo); });
    overlayRoot.querySelector('#menu-rail')?.addEventListener('click', openRailRequest);
    overlayRoot.querySelector('#menu-stats')?.addEventListener('click', () => navigate('stats'));
    overlayRoot.querySelector('#menu-history')?.addEventListener('click', () => navigate('history'));
  });
}

function openDesignSheet() {
  const choices = [
    ['balanced', 'A', 'Balanced', 'The reference layout. Equal emphasis on table state, personal cards and actions.'],
    ['table', 'B', 'Table first', 'A more immersive felt with larger community and personal cards. Opponents use a tighter grid.'],
    ['action', 'C', 'Action first', 'The clearest decision state, with larger controls and stronger contrast. The table becomes more compact.'],
  ];
  openSheet(`
    ${sheetHeader('Compare layouts', 'Switch instantly, try the same hand, then tell me which parts you want combined.')}
    <div class="design-sheet-list">
      ${choices.map(([id, letter, name, description]) => `<button class="design-sheet-option${state.design === id ? ' selected' : ''}" data-sheet-design="${id}" type="button"><b>${letter}</b><span><strong>${escapeHtml(name)}</strong><small>${escapeHtml(description)}</small></span>${state.design === id ? '<em>Current</em>' : ''}</button>`).join('')}
    </div>
  `, () => overlayRoot.querySelectorAll('[data-sheet-design]').forEach((button) => button.addEventListener('click', () => setDesign(button.dataset.sheetDesign))));
}

function openRailRequest() {
  openSheet(`
    ${sheetHeader('Rail Mode request', 'Marco is out of chips and asks to watch your private cards from the next hand.')}
    <div class="sheet-section">
      <div style="display:flex;align-items:center;gap:12px"><span class="mode-icon" aria-hidden="true">${icon('eye')}</span><div><strong>Marco wants to rail you</strong><div class="muted small" style="margin-top:3px">The table will see that Rail Mode is active. You can stop sharing at any time.</div></div></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1.3fr;gap:8px">
      <button class="secondary" id="rail-deny" type="button">Deny</button>
      <button class="gold-button" id="rail-allow" type="button">Allow next hand</button>
    </div>
  `, () => {
    overlayRoot.querySelector('#rail-deny')?.addEventListener('click', closeSheet);
    overlayRoot.querySelector('#rail-allow')?.addEventListener('click', () => { state.railApproved = true; closeSheet(); render(); });
  });
}

function showPrototypeNotice(title, description) {
  openSheet(`${sheetHeader(title, description)}<button class="primary full" data-close-sheet type="button">Back</button>`);
}

function renderStats() {
  app.innerHTML = `
    <main class="scroll-screen">
      <header class="scroll-header">${buttonIcon('back', 'Back to table', 'stats-back')}<h1>Session statistics</h1><span></span></header>
      <div class="scroll-content">
        <section class="summary-card">
          <div class="eyebrow">${escapeHtml(demoStats.session)}</div>
          <h2 style="margin-top:5px">${escapeHtml(demoStats.player)}</h2>
          <div class="metric-grid">${demoStats.metrics.map(([value, label]) => `<div class="metric"><strong>${escapeHtml(value)}</strong><span>${escapeHtml(label)}</span></div>`).join('')}</div>
        </section>
        <section class="summary-card">
          <h2>Recent hands</h2>
          ${demoStats.hands.map((hand) => `
            <button class="hand-row" type="button" data-hand="${hand.number}">
              <span class="hand-number">#${hand.number}${hand.marked ? '<br>★' : ''}</span>
              <span class="hand-summary"><strong>${escapeHtml(hand.title)}</strong><span>${escapeHtml(hand.detail)}</span></span>
              <span class="hand-net ${hand.net >= 0 ? 'positive' : 'negative'}">${hand.net >= 0 ? '+' : ''}${formatChips(hand.net)}</span>
            </button>
          `).join('')}
        </section>
      </div>
    </main>
  `;
  bind('#stats-back', 'click', () => navigate('table'));
  document.querySelectorAll('[data-hand]').forEach((button) => button.addEventListener('click', () => navigate('history')));
}

function renderHistory() {
  const history = demoHistory;
  app.innerHTML = `
    <main class="scroll-screen">
      <header class="scroll-header">${buttonIcon('back', 'Back to statistics', 'history-back')}<h1>Hand #${history.number}</h1><button class="icon-button" type="button" aria-label="Bookmark hand">★</button></header>
      <div class="scroll-content">
        <section class="summary-card">
          <div class="eyebrow">Hand result</div>
          <h2 style="margin-top:5px">${escapeHtml(history.title)}</h2>
          <div class="board" style="margin:14px 0 4px">${history.board.map((card) => cardHtml(card)).join('')}</div>
        </section>
        <section class="summary-card">
          <h2>Action replay</h2>
          <div class="timeline">${history.timeline.map(([street, action, context]) => `<div class="timeline-item"><div class="timeline-street">${escapeHtml(street)}</div><div class="timeline-action">${escapeHtml(action)}<span>${escapeHtml(context)}</span></div></div>`).join('')}</div>
        </section>
        <button class="secondary full" type="button">Share public hand summary</button>
      </div>
    </main>
  `;
  bind('#history-back', 'click', () => navigate('stats'));
}

function render() {
  if (state.screen === 'table') renderTable();
  else if (state.screen === 'stats') renderStats();
  else if (state.screen === 'history') renderHistory();
  else renderHome();
}

render();

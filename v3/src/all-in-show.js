import { cardHtml, escapeHtml, formatChips } from './lib.js';

function sparkHtml(index) {
  const left = 4 + ((index * 37) % 92);
  const top = 62 + ((index * 17) % 32);
  const delay = ((index * 13) % 18) / 10;
  const duration = 1.6 + ((index * 7) % 12) / 10;
  return `<i class="spark" aria-hidden="true" style="left:${left}%;top:${top}%;animation-delay:${delay}s;animation-duration:${duration}s"></i>`;
}

export function showAllIn(root, data, onClose) {
  const players = data.players.map((player) => `
    <article class="show-player${player.winner ? ' winner' : ''}">
      <div class="show-player-head">
        <strong>${escapeHtml(player.name)}</strong>
        <span class="show-equity">${escapeHtml(player.equity)}%</span>
      </div>
      <div class="show-cards">${player.cards.map((card) => cardHtml(card)).join('')}</div>
      <div class="small muted" style="margin-top:8px">${escapeHtml(player.hand)}</div>
      <div class="equity-track" aria-label="${escapeHtml(player.name)} equity ${escapeHtml(player.equity)} percent">
        <i style="width:${Math.max(0, Math.min(100, player.equity))}%"></i>
      </div>
    </article>
  `).join('');

  const boards = data.boards || (data.board ? [data.board] : []);
  const boardMarkup = boards.length > 1
    ? `<div class="show-boards">${boards.map((board, index) => `<div class="show-run"><span>BOARD ${index + 1}</span><div class="show-board" aria-label="Board ${index + 1}">${board.map((card) => cardHtml(card)).join('')}</div></div>`).join('')}</div>`
    : `<div class="show-board" aria-label="Final board">${(boards[0] || []).map((card) => cardHtml(card)).join('')}</div>`;

  root.innerHTML = `
    <section class="show-overlay" role="dialog" aria-modal="true" aria-label="All-in Show">
      ${Array.from({ length: 20 }, (_, index) => sparkHtml(index)).join('')}
      <header class="show-top">
        <strong>ALL-IN SHOW · ${escapeHtml(data.levelLabel || 'SPICY').toUpperCase()}</strong>
        <button class="show-skip" id="show-skip" type="button">Skip</button>
      </header>
      <div class="show-stage">
        <div class="show-pot"><span>TOTAL POT</span><strong>${formatChips(data.pot)}</strong></div>
        <div class="show-players">${players}</div>
        ${boardMarkup}
        <div class="show-result">
          <div class="moment">${escapeHtml(data.moment)}</div>
          <p>${escapeHtml(data.description)}</p>
        </div>
      </div>
      <footer class="show-foot">
        <button class="primary" id="show-result-button" type="button">Return to the table</button>
      </footer>
    </section>
  `;

  const onKeyDown = (event) => { if (event.key === 'Escape') close(); };
  function close() {
    document.removeEventListener('keydown', onKeyDown);
    root.replaceChildren();
    onClose?.();
  }
  root.querySelector('#show-skip')?.addEventListener('click', close, { once: true });
  root.querySelector('#show-result-button')?.addEventListener('click', close, { once: true });
  document.addEventListener('keydown', onKeyDown);
}

if (typeof globalThis !== 'undefined') globalThis.PokerAllInShow = { showAllIn };

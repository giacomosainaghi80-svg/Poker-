const SUITS = {
  s: { symbol: '♠', red: false },
  h: { symbol: '♥', red: true },
  d: { symbol: '♦', red: true },
  c: { symbol: '♣', red: false },
};

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function formatChips(value) {
  return Number(value).toLocaleString('en-US');
}

export function cardHtml(card, extraClass = '') {
  if (card === null || card === undefined) {
    return `<span class="playing-card empty ${escapeHtml(extraClass)}" aria-label="Card not dealt"></span>`;
  }
  if (card === 'back') {
    return `<span class="playing-card back ${escapeHtml(extraClass)}" aria-label="Face-down card"></span>`;
  }
  const rank = card.slice(0, -1).toUpperCase();
  const suit = SUITS[card.slice(-1).toLowerCase()];
  if (!suit) return `<span class="playing-card empty ${escapeHtml(extraClass)}" aria-label="Unknown card"></span>`;
  const label = `${rank}${suit.symbol}`;
  return `<span class="playing-card${suit.red ? ' red' : ''} ${escapeHtml(extraClass)}" aria-label="${escapeHtml(label)}">${escapeHtml(label)}</span>`;
}

export function icon(name) {
  const paths = {
    back: '<path d="M15 18l-6-6 6-6"/><path d="M9 12h10"/>',
    menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    chart: '<path d="M5 19V9M12 19V5M19 19v-7"/>',
    history: '<path d="M4 12a8 8 0 1 0 2.3-5.7L4 8"/><path d="M4 4v4h4M12 8v5l3 2"/>',
    eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.5"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
}

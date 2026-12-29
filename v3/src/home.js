import './register-sw.js';
import { escapeHtml } from './lib.js';

const app = document.querySelector('#app');

const modes = [
  {
    href: 'point.html',
    icon: '±',
    title: 'Track scores only',
    description: 'Enter each player’s result after the hand. No digital betting.',
  },
  {
    href: 'cash.html',
    icon: '♣',
    title: 'Real cards, digital chips',
    description: 'Use your deck. Phones handle actions, pots, balances and settlement.',
  },
  {
    href: 'cash.html?mode=dealt',
    icon: '🂠',
    title: 'No cards or chips',
    description: 'Phones deal private cards and run the complete Hold’em game.',
  },
];

app.innerHTML = `
  <main class="home-screen">
    <div class="home-wrap">
      <header class="brand">
        <div class="brand-mark" aria-hidden="true">♠</div>
        <div><h1>Poker Score</h1><p>Run the game. Keep the table moving.</p></div>
      </header>
      <section class="home-heading">
        <div class="eyebrow">Version 3 beta</div>
        <h2>What are you playing with?</h2>
        <p>Texas Hold’em with clearer decisions, safer controls, richer hand review and a phone-first table.</p>
      </section>
      <nav class="mode-list" aria-label="Choose a game mode">
        ${modes.map((mode) => `
          <a class="mode-card" href="${escapeHtml(mode.href)}">
            <span class="mode-icon" aria-hidden="true">${escapeHtml(mode.icon)}</span>
            <span class="mode-copy"><strong>${escapeHtml(mode.title)}</strong><span>${escapeHtml(mode.description)}</span></span>
            <span class="mode-arrow" aria-hidden="true">›</span>
          </a>
        `).join('')}
      </nav>
      <p class="home-foot"><strong>Version 3 beta</strong><span aria-hidden="true"> · </span><a href="../v2/">Open stable V2</a><span aria-hidden="true"> · </span><a href="../v3-test/">Open test version</a><span aria-hidden="true"> · </span><a href="prototype.html">Open UI lab</a></p>
    </div>
  </main>
`;

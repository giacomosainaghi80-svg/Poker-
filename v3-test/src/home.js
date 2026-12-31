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
  {
    href: 'cash.html?mode=dealt&test=1',
    icon: '🧪',
    title: 'Test with three bots',
    description: 'Try actions, all-ins, Run it twice, and straddles locally. Nothing is saved to Firebase.',
  },
  {
    href: 'theme-lab.html',
    icon: '◈',
    title: 'All-in Show Theme Lab',
    description: 'Compare Casino and Clockwork art, variants, intensity, copy, motion and sound without creating a table.',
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
        <div class="eyebrow">Version 3 test</div>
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
      <p class="home-foot"><strong>Version 3 test</strong><span aria-hidden="true"> · </span><a href="../v3/">Open stable V3</a><span aria-hidden="true"> · </span><a href="../v2/">Open V2</a></p>
    </div>
  </main>
`;

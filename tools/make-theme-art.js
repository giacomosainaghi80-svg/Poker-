#!/usr/bin/env node
'use strict';
// Draws the original table-world artwork for the scenic table styles into v3/themes/*.svg.
// Source of the look: docs/design/theme-moodboards-2026-12-31/ART_DIRECTION.md (spec: v3/THEME_WORLDS_SPEC.md).
// Every picture is original vector art (no fonts, no external files). Edit the numbers below and run:
//   node tools/make-theme-art.js          (writes the files)
//   node tools/make-theme-art.js --check  (fails when the files are out of date)
// Layout of each world: one static backdrop ("-back") plus a few small motion layers that the page moves
// with CSS transforms only (cheap on phones). Positions/speeds of those layers live in cash-v3.css
// ("Table worlds" block), so most fine-tuning needs only CSS.
const fs = require('node:fs'), path = require('node:path');
const OUT = path.join(__dirname, '..', 'v3', 'themes');

const P = {                      // palettes from the art direction
  wonder: { night:'#0a1230', bruise:'#3a1d4a', plum:'#24102e', crimson:'#a3173a', parchment:'#efe1c4', turq:'#4ff2dc', ink:'#12091a' },
  casino: { black:'#06070a', glass:'#0c1722', oxblood:'#5a1018', green:'#0d4a35', champagne:'#d9b56a', ivory:'#f6efe0', marble:'#101114' },
  clock:  { steel:'#07090c', steel2:'#131a22', oxide:'#23384a', brass:'#c8892f', brass2:'#f0c36c', cyan:'#9fe3ea', ivory:'#efe6d2', red:'#ff4b3a' },
};
const f = n => +n.toFixed(1);
const svg = (w, h, body, fit = 'slice') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid ${fit}">${body}</svg>\n`;
const heart = (x, y, s, fill) => `<path fill="${fill}" d="M${f(x)} ${f(y + s * .9)} C${f(x - s * 1.2)} ${f(y + s * .1)} ${f(x - s * .7)} ${f(y - s * .7)} ${f(x)} ${f(y - s * .15)} C${f(x + s * .7)} ${f(y - s * .7)} ${f(x + s * 1.2)} ${f(y + s * .1)} ${f(x)} ${f(y + s * .9)}Z"/>`;
const spade = (x, y, s, fill) => `<path fill="${fill}" d="M${f(x)} ${f(y - s * .9)} C${f(x - s * 1.2)} ${f(y - s * .05)} ${f(x - s * .7)} ${f(y + s * .75)} ${f(x)} ${f(y + s * .2)} C${f(x + s * .7)} ${f(y + s * .75)} ${f(x + s * 1.2)} ${f(y - s * .05)} ${f(x)} ${f(y - s * .9)}Z M${f(x - s * .25)} ${f(y + s * .9)} L${f(x)} ${f(y + s * .1)} L${f(x + s * .25)} ${f(y + s * .9)}Z"/>`;
const card = (x, y, w, rot, suit, red, c) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${rot})"><rect x="${f(-w / 2)}" y="${f(-w * .7)}" width="${f(w)}" height="${f(w * 1.4)}" rx="${f(w * .12)}" fill="${c.parchment}" stroke="${c.ink}" stroke-width="${f(w * .06)}"/>${suit === 'h' ? heart(0, 0, w * .26, red ? c.crimson : c.ink) : spade(0, 0, w * .26, red ? c.crimson : c.ink)}</g>`;
function gearPath(cx, cy, r, teeth, depth) {        // a machined gear outline
  const pts = []; const step = Math.PI * 2 / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    [[a, r - depth], [a + step * .18, r], [a + step * .5, r], [a + step * .68, r - depth]].forEach(([t, rr]) => pts.push(f(cx + Math.cos(t) * rr) + ' ' + f(cy + Math.sin(t) * rr)));
  }
  return 'M' + pts.join(' L') + 'Z';
}

// ---------------------------------------------------------------- Wonderland: the beautiful wrongness
function wonderBack() {
  const c = P.wonder, W = 600, H = 1000, hx = 300, hy = 560;
  let road = '';                                       // checkerboard road in perspective, toward the castle door
  const rows = 15, cols = 6, bottomL = -140, bottomR = 740, topL = 282, topR = 318;
  const yAt = t => hy + (H - hy) * Math.pow(t, 1.9);
  const xAt = (t, u) => { const l = topL + (bottomL - topL) * ((yAt(t) - hy) / (H - hy)), r = topR + (bottomR - topR) * ((yAt(t) - hy) / (H - hy)); return l + (r - l) * u; };
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const t0 = i / rows, t1 = (i + 1) / rows, u0 = j / cols, u1 = (j + 1) / cols;
    const fill = (i + j) % 2 ? c.parchment : c.plum;
    road += `<path fill="${fill}" d="M${f(xAt(t0, u0))} ${f(yAt(t0))} L${f(xAt(t0, u1))} ${f(yAt(t0))} L${f(xAt(t1, u1))} ${f(yAt(t1))} L${f(xAt(t1, u0))} ${f(yAt(t1))}Z"/>`;
  }
  const castle = (flip) => {                          // towers with crimson roofs and a heart window
    const g = `<rect x="262" y="440" width="76" height="122" fill="${c.ink}"/><path d="M252 444 L300 360 L348 444Z" fill="${c.crimson}"/>`
      + `<rect x="214" y="478" width="40" height="84" fill="${c.ink}"/><path d="M206 482 L234 420 L262 482Z" fill="${c.crimson}"/>`
      + `<rect x="346" y="478" width="40" height="84" fill="${c.ink}"/><path d="M338 482 L366 420 L394 482Z" fill="${c.crimson}"/>`
      + `<path d="M286 562 L286 522 Q300 500 314 522 L314 562Z" fill="#05030a"/>` + heart(300, 466, 11, c.turq);
    return flip ? `<g transform="matrix(1 0 0 -1 0 590)" opacity=".23">${g}</g>` : g;   // the second, upside-down horizon
  };
  // the Cat is also the sky: a huge, almost invisible head around the castle
  const catSky = `<path d="M110 360 L150 120 L250 250 Q300 236 350 250 L450 120 L490 360 Q520 470 470 560 L130 560 Q80 470 110 360Z" fill="none" stroke="${c.turq}" stroke-opacity=".16" stroke-width="5"/>`;
  const fog = `<rect x="0" y="${hy - 70}" width="${W}" height="150" fill="url(#wfog)"/>`;
  const cards = [card(70, 250, 54, -18, 'h', true, c), card(540, 190, 46, 22, 's', false, c), card(510, 690, 50, 14, 'h', true, c), card(80, 760, 44, -10, 's', false, c)].join('');
  const stars = Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 137) % W}" cy="${(i * 89) % 420}" r="${i % 3 ? 1.2 : 2}" fill="${c.parchment}" opacity="${.2 + (i % 4) * .12}"/>`).join('');
  return svg(W, H, `<defs><linearGradient id="wsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.night}"/><stop offset=".5" stop-color="${c.bruise}"/><stop offset="1" stop-color="#1a0b22"/></linearGradient>`
    + `<radialGradient id="wglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${c.turq}" stop-opacity=".22"/><stop offset="1" stop-color="${c.turq}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="wfog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.bruise}" stop-opacity="0"/><stop offset=".45" stop-color="${c.bruise}" stop-opacity=".85"/><stop offset="1" stop-color="${c.bruise}" stop-opacity="0"/></linearGradient></defs>`
    + `<rect width="${W}" height="${H}" fill="url(#wsky)"/>${stars}<ellipse cx="300" cy="420" rx="300" ry="230" fill="url(#wglow)"/>`
    + castle(true) + catSky + road + castle(false) + fog + cards);
}
function wonderEyes() {               // only the eyes: they arrive before the Cat
  const c = P.wonder;
  const eye = (x, flip) => `<g transform="translate(${x} 60)${flip ? ' scale(-1 1)' : ''}"><path d="M-62 0 Q-20 -40 58 -6 Q10 36 -62 0Z" fill="${c.turq}" filter="url(#eg)"/><path d="M-4 -30 Q8 0 -4 30 Q-14 0 -4 -30Z" fill="${c.ink}"/></g>`;
  return svg(360, 120, `<defs><filter id="eg" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${eye(95, false)}${eye(265, true)}`, 'meet');
}
function wonderGrin() {               // the grin that stays after everything else is gone
  const c = P.wonder;
  let teeth = ''; for (let i = 1; i < 14; i++) { const x = 30 + i * 21.4, y = 40 + Math.sin(i / 14 * Math.PI) * 38; teeth += `<path d="M${f(x)} ${f(y - 2)} L${f(x + 5)} ${f(y + 14)} L${f(x + 10)} ${f(y - 2)}Z" fill="${c.plum}"/>`; }
  return svg(360, 130, `<path d="M18 30 Q180 140 342 30 Q180 92 18 30Z" fill="${c.parchment}" stroke="${c.ink}" stroke-width="6" stroke-linejoin="round"/>${teeth}`, 'meet');
}
function wonderRise() {               // cards that fall upward (tiles vertically; the page scrolls it up)
  const c = P.wonder; let g = '';
  [[60, 120, 34, -20, 'h', 1], [300, 300, 26, 16, 's', 0], [520, 80, 30, 30, 'h', 1], [180, 520, 22, -8, 's', 0], [460, 640, 32, -26, 'h', 1], [90, 840, 24, 12, 's', 0], [380, 900, 20, 40, 'h', 1]]
    .forEach(([x, y, w, r, s, red]) => { g += card(x, y, w, r, s, !!red, c); });
  return svg(600, 1000, `<g opacity=".8">${g}</g>`, 'meet');
}

// ---------------------------------------------------------------- Private Casino: you made it, so did the sharks
function casinoBack() {
  const c = P.casino, W = 600, H = 1000;
  let city = ''; const towers = [[0, 330, 70], [64, 260, 58], [118, 300, 46], [160, 210, 74], [230, 280, 52], [278, 240, 60], [336, 300, 40], [372, 190, 80], [448, 270, 54], [500, 230, 64], [560, 300, 50]];
  towers.forEach(([x, top, w], k) => {
    city += `<rect x="${x}" y="${top}" width="${w}" height="${470 - top}" fill="#05080c"/>`;
    for (let y = top + 18; y < 450; y += 26) for (let xx = x + 9; xx < x + w - 8; xx += 15) if ((xx * 7 + y * 3 + k) % 5 === 0) city += `<rect x="${xx}" y="${y}" width="5" height="9" fill="${c.champagne}" opacity="${.35 + ((xx + y) % 3) * .2}"/>`;
  });
  const lamps = `<g filter="url(#cglow)"><rect x="120" y="96" width="360" height="6" rx="3" fill="${c.champagne}"/>`
    + [180, 300, 420].map(x => `<rect x="${x - 2}" y="100" width="4" height="${x === 300 ? 34 : 48}" fill="${c.champagne}"/><rect x="${x - 46}" y="${x === 300 ? 132 : 146}" width="92" height="5" rx="2.5" fill="#ffe7b0"/>`).join('') + `</g>`;
  let veins = ''; for (let i = 0; i < 9; i++) { const y = 560 + i * 52; veins += `<path d="M-20 ${y} C 140 ${y - 40} 260 ${y + 50} 380 ${y - 10} S 560 ${y + 30} 640 ${y - 20}" fill="none" stroke="${c.champagne}" stroke-opacity="${.05 + (i % 3) * .03}" stroke-width="1.4"/>`; }
  const tableRim = `<ellipse cx="300" cy="760" rx="330" ry="150" fill="url(#cfelt)" stroke="${c.champagne}" stroke-opacity=".55" stroke-width="5"/><ellipse cx="300" cy="760" rx="300" ry="128" fill="none" stroke="${c.champagne}" stroke-opacity=".18" stroke-width="2"/>`;
  const chair = (x, y, s) => `<path d="M${x - 50 * s} ${y + 90 * s} Q${x - 56 * s} ${y - 20 * s} ${x} ${y - 30 * s} Q${x + 56 * s} ${y - 20 * s} ${x + 50 * s} ${y + 90 * s}Z" fill="#030405" stroke="${c.champagne}" stroke-opacity=".12"/><circle cx="${x}" cy="${y - 50 * s}" r="${24 * s}" fill="#030405"/>`;
  return svg(W, H, `<defs><linearGradient id="csky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#03050a"/><stop offset=".45" stop-color="${c.glass}"/><stop offset=".47" stop-color="${c.black}"/><stop offset="1" stop-color="${c.marble}"/></linearGradient>`
    + `<radialGradient id="cfelt" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#145c43"/><stop offset=".7" stop-color="${c.green}"/><stop offset="1" stop-color="#051b14"/></radialGradient>`
    + `<filter id="cglow" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
    + `<rect width="${W}" height="${H}" fill="url(#csky)"/>`
    + `<rect x="26" y="70" width="548" height="400" rx="14" fill="none" stroke="#2b3b49" stroke-width="5"/>${city}`
    + [163, 300, 437].map(x => `<rect x="${x - 1.5}" y="72" width="3" height="396" fill="#2b3b49"/>`).join('')
    + `<rect x="26" y="70" width="548" height="400" rx="14" fill="#9fc4e8" opacity=".04"/>` + lamps + veins + tableRim
    + chair(70, 690, 1.2) + chair(530, 690, 1.2) + chair(300, 960, 1.4)
    + `<rect width="${W}" height="${H}" fill="url(#cvig)"/><defs><radialGradient id="cvig" cx=".5" cy=".55" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient></defs>`);
}
function casinoSpot() {               // one warm spotlight cone, pivoting from the top
  const c = P.casino;
  return svg(300, 900, `<defs><linearGradient id="sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c8" stop-opacity=".55"/><stop offset=".7" stop-color="${c.champagne}" stop-opacity=".08"/><stop offset="1" stop-color="${c.champagne}" stop-opacity="0"/></linearGradient></defs><path d="M140 0 L160 0 L300 900 L0 900Z" fill="url(#sp)"/><ellipse cx="150" cy="880" rx="150" ry="22" fill="#ffe7b0" opacity=".12"/>`, 'meet');
}
function casinoFin() {                // a shark fin barely moving at the edge of the light
  const c = P.casino;
  return svg(200, 160, `<path d="M20 150 Q70 120 96 20 Q120 70 180 150Z" fill="#020304"/><path d="M96 20 Q120 70 180 150" fill="none" stroke="${c.champagne}" stroke-opacity=".55" stroke-width="2.5"/><path d="M0 150 Q100 132 200 150" fill="none" stroke="${c.ivory}" stroke-opacity=".18" stroke-width="2"/>`, 'meet');
}

// ---------------------------------------------------------------- Clockwork: the machine knows the odds
function clockBack() {
  const c = P.clock, W = 600, H = 1000;
  const pipe = (d, w) => `<path d="${d}" fill="none" stroke="${c.oxide}" stroke-width="${w + 6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c.brass}" stroke-opacity=".7" stroke-width="${w / 3}" stroke-linecap="round"/>`;
  const gauge = (x, y, r, a) => `<g transform="translate(${x} ${y})"><circle r="${r + 6}" fill="${c.brass}"/><circle r="${r}" fill="${c.ivory}"/>`
    + Array.from({ length: 9 }, (_, i) => { const t = (-220 + i * 32.5) * Math.PI / 180; return `<path d="M${f(Math.cos(t) * r * .78)} ${f(Math.sin(t) * r * .78)} L${f(Math.cos(t) * r * .92)} ${f(Math.sin(t) * r * .92)}" stroke="#1a1a1a" stroke-width="2"/>`; }).join('')
    + `<path d="M0 0 L${f(Math.cos(a) * r * .8)} ${f(Math.sin(a) * r * .8)}" stroke="#111" stroke-width="4" stroke-linecap="round"/><circle r="4" fill="${c.red}"/></g>`;
  let dust = ''; for (let i = 0; i < 160; i++) dust += `<rect x="${(i * 211) % W}" y="${(i * 137) % H}" width="1.4" height="1.4" fill="#fff" opacity="${.03 + (i % 5) * .015}"/>`;
  const human = `<g fill="#020305"><circle cx="300" cy="618" r="13"/><path d="M280 700 Q282 640 300 634 Q318 640 320 700Z"/></g>`;
  return svg(W, H, `<defs><radialGradient id="kb" cx=".5" cy=".32" r=".8"><stop offset="0" stop-color="${c.steel2}"/><stop offset=".6" stop-color="${c.steel}"/><stop offset="1" stop-color="#030406"/></radialGradient>`
    + `<radialGradient id="kcore" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#2a1a0a"/><stop offset=".55" stop-color="#0a0806"/><stop offset="1" stop-color="#050506"/></radialGradient></defs>`
    + `<rect width="${W}" height="${H}" fill="url(#kb)"/>${dust}`
    + pipe('M-20 120 H120 Q150 120 150 150 V300 Q150 330 180 330 H200', 16) + pipe('M620 160 H500 Q470 160 470 190 V330 Q470 360 440 360 H410', 16)
    + pipe('M-20 760 H90 Q120 760 120 730 V560 Q120 530 150 530 H190', 12) + pipe('M620 820 H520 Q490 820 490 790 V600 Q490 570 460 570 H420', 12)
    + `<circle cx="300" cy="340" r="235" fill="none" stroke="${c.oxide}" stroke-width="14"/><circle cx="300" cy="340" r="168" fill="url(#kcore)"/>`
    + gauge(150, 90, 42, -2.4) + gauge(450, 90, 42, -.7) + gauge(130, 900, 36, -1.2) + gauge(470, 900, 36, -2.1) + human);
}
function clockRing() {                // the enormous calculating ring (turns very slowly)
  const c = P.clock; let ticks = '';
  for (let i = 0; i < 48; i++) { const a = i * 7.5; ticks += `<rect x="-9" y="-212" width="18" height="${i % 4 ? 26 : 40}" rx="2" fill="${i % 4 ? c.brass : c.brass2}" transform="rotate(${a})"/>`; }
  const arms = [45, 135, 225, 315].map(a => `<path d="M-14 -150 L14 -150 L20 -206 L-20 -206Z" fill="${c.brass}" transform="rotate(${a})"/>`).join('');
  return svg(460, 460, `<g transform="translate(230 230)"><circle r="200" fill="none" stroke="${c.brass}" stroke-opacity=".35" stroke-width="3"/>${ticks}${arms}</g>`, 'meet');
}
function clockOrbit() {               // pale cyan calculation orbit (turns the other way)
  const c = P.clock;
  return svg(400, 400, `<g transform="translate(200 200)"><circle r="150" fill="none" stroke="${c.cyan}" stroke-opacity=".7" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round"/><circle r="120" fill="none" stroke="${c.cyan}" stroke-opacity=".25" stroke-width="1.5"/>`
    + [0, 120, 240].map(a => `<circle cx="0" cy="-150" r="6" fill="${c.cyan}" transform="rotate(${a})"/>`).join('') + `<path d="M-24 -120 H-8 M8 -120 H24" stroke="${c.cyan}" stroke-width="3" transform="rotate(90)"/></g>`, 'meet');
}
function clockGear() {                // one machined gear; the page places several at different ratios
  const c = P.clock;
  return svg(200, 200, `<path d="${gearPath(100, 100, 92, 18, 14)}" fill="${c.brass}"/><circle cx="100" cy="100" r="58" fill="#0b0a08"/><circle cx="100" cy="100" r="40" fill="none" stroke="${c.brass2}" stroke-width="8"/><circle cx="100" cy="100" r="12" fill="${c.cyan}"/>`
    + [0, 60, 120, 180, 240, 300].map(a => `<rect x="96" y="44" width="8" height="18" fill="${c.brass}" transform="rotate(${a} 100 100)"/>`).join(''), 'meet');
}

const FILES = {
  'wonderland-back.svg': wonderBack, 'wonderland-eyes.svg': wonderEyes, 'wonderland-grin.svg': wonderGrin, 'wonderland-rise.svg': wonderRise,
  'casino-back.svg': casinoBack, 'casino-spot.svg': casinoSpot, 'casino-fin.svg': casinoFin,
  'clockwork-back.svg': clockBack, 'clockwork-ring.svg': clockRing, 'clockwork-orbit.svg': clockOrbit, 'clockwork-gear.svg': clockGear,
};
const check = process.argv.includes('--check'); let stale = 0;
fs.mkdirSync(OUT, { recursive: true });
for (const [name, draw] of Object.entries(FILES)) {
  const file = path.join(OUT, name), text = draw();
  if (check) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) { console.error('stale: v3/themes/' + name); stale++; } }
  else fs.writeFileSync(file, text);
}
if (check && stale) process.exit(1);
console.log(check ? 'Theme art matches tools/make-theme-art.js' : 'Wrote ' + Object.keys(FILES).length + ' theme art files to v3/themes/');

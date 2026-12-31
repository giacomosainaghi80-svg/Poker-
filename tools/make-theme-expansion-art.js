#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'v3', 'themes');
const check = process.argv.includes('--check');
const f = value => +Number(value).toFixed(1);
const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>\n`;
const pathEl = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, stroke, width, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const ellipse = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const circle = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;

const sharedDefs = `
<filter id="grain" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="4" seed="83" result="n"/><feColorMatrix in="n" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 .16 0"/><feBlend in="SourceGraphic" mode="soft-light"/></filter>
<filter id="fineGrain"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="3" seed="31"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 .08 0"/><feBlend in="SourceGraphic" mode="overlay"/></filter>
<filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="10" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="deepGlow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="24" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="soft"><feGaussianBlur stdDeviation="18"/></filter>
<filter id="fog"><feTurbulence type="fractalNoise" baseFrequency=".008 .025" numOctaves="4" seed="47"/><feColorMatrix values="1 0 0 0 .32 0 1 0 0 .38 0 0 1 0 .48 0 0 0 .34 0"/><feGaussianBlur stdDeviation="9"/></filter>
<filter id="distort"><feTurbulence type="fractalNoise" baseFrequency=".006 .018" numOctaves="3" seed="19" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="18" xChannelSelector="R" yChannelSelector="B"/></filter>
<linearGradient id="skyDawn" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#07142f"/><stop offset=".35" stop-color="#244a76"/><stop offset=".66" stop-color="#d9876e"/><stop offset="1" stop-color="#f3bf79"/></linearGradient>
<linearGradient id="skyStorm" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#01040c"/><stop offset=".42" stop-color="#15152d"/><stop offset=".72" stop-color="#3e2144"/><stop offset="1" stop-color="#09050d"/></linearGradient>
<radialGradient id="sun"><stop stop-color="#fffbd8"/><stop offset=".28" stop-color="#ffd886"/><stop offset="1" stop-color="#d16d4b" stop-opacity="0"/></radialGradient>
<linearGradient id="sapphire" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#061325"/><stop offset=".22" stop-color="#1e5d8e"/><stop offset=".48" stop-color="#75c7e8"/><stop offset=".61" stop-color="#173f6c"/><stop offset="1" stop-color="#030710"/></linearGradient>
<linearGradient id="emerald" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#04110e"/><stop offset=".3" stop-color="#16765d"/><stop offset=".54" stop-color="#70dfb0"/><stop offset=".7" stop-color="#123c35"/><stop offset="1" stop-color="#020706"/></linearGradient>
<linearGradient id="obsidian" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#010103"/><stop offset=".25" stop-color="#25153f"/><stop offset=".48" stop-color="#7564a9"/><stop offset=".58" stop-color="#151124"/><stop offset="1" stop-color="#000"/></linearGradient>
<linearGradient id="membrane" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#14324a"/><stop offset=".5" stop-color="#5e8ea0" stop-opacity=".72"/><stop offset="1" stop-color="#081522"/></linearGradient>
<linearGradient id="stone" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b1118"/><stop offset=".3" stop-color="#4e5961"/><stop offset=".52" stop-color="#151c23"/><stop offset=".76" stop-color="#687078"/><stop offset="1" stop-color="#07090d"/></linearGradient>
<linearGradient id="bone" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#524f47"/><stop offset=".35" stop-color="#e4ddc7"/><stop offset=".68" stop-color="#8f897b"/><stop offset="1" stop-color="#292824"/></linearGradient>
<radialGradient id="fire"><stop stop-color="#fff7b0"/><stop offset=".22" stop-color="#ffc23f"/><stop offset=".5" stop-color="#ef4a20"/><stop offset="1" stop-color="#5c0710" stop-opacity="0"/></radialGradient>
<linearGradient id="neonSky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#080327"/><stop offset=".32" stop-color="#29104f"/><stop offset=".65" stop-color="#071735"/><stop offset="1" stop-color="#02030b"/></linearGradient>
<linearGradient id="upperCity" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff6d9"/><stop offset=".24" stop-color="#c3a969"/><stop offset=".5" stop-color="#fff2c4"/><stop offset=".72" stop-color="#6b5b49"/><stop offset="1" stop-color="#191828"/></linearGradient>
<linearGradient id="underCity" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#030610"/><stop offset=".35" stop-color="#152849"/><stop offset=".55" stop-color="#49166d"/><stop offset=".78" stop-color="#082937"/><stop offset="1" stop-color="#010205"/></linearGradient>
<linearGradient id="neonMix" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#00f6ff"/><stop offset=".25" stop-color="#8a5cff"/><stop offset=".5" stop-color="#ff36b7"/><stop offset=".75" stop-color="#ffef5c"/><stop offset="1" stop-color="#45ff8a"/></linearGradient>
<pattern id="scan" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 1H7" stroke="#fff" stroke-opacity=".07"/></pattern>
<pattern id="circuit" width="72" height="72" patternUnits="userSpaceOnUse"><path d="M5 12H42V34H66M18 65V49H52" fill="none" stroke="#31efff" stroke-opacity=".23" stroke-width="3"/><circle cx="42" cy="12" r="4" fill="#ff39b7"/></pattern>
`;

function mountains(level, fill, opacity = 1) {
  const y = 710 + level * 135;
  let d = `M0 ${1600} L0 ${y}`;
  const points = 11;
  for (let i = 0; i <= points; i++) {
    const x = i * 900 / points;
    const peak = y - (110 + ((i * 83 + level * 47) % 250)) * (i % 2 ? .72 : 1);
    d += ` L${f(x)} ${f(peak)} L${f(x + 900 / points / 2)} ${f(y + ((i * 29) % 70))}`;
  }
  return pathEl(d + ` L900 1600Z`, fill, `opacity="${opacity}"`);
}

function clouds(y, opacity, tint = '#d9e8ed') {
  let out = `<g opacity="${opacity}" filter="url(#soft)" fill="${tint}">`;
  for (let i = 0; i < 11; i++) {
    const x = -60 + i * 95;
    out += ellipse(x, y + (i % 3) * 34, 110 + (i % 4) * 28, 40 + (i % 2) * 18, tint);
  }
  return out + '</g>';
}

function runeRing(cx, cy, radius, color, opacity = .8) {
  let marks = '';
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI * 2 / 24;
    const x1 = cx + Math.cos(a) * (radius - 18), y1 = cy + Math.sin(a) * (radius - 18);
    const x2 = cx + Math.cos(a) * radius, y2 = cy + Math.sin(a) * radius;
    marks += line(`M${f(x1)} ${f(y1)} L${f(x2)} ${f(y2)}`, color, i % 3 ? 4 : 8, 'stroke-linecap="round"');
  }
  return `<g opacity="${opacity}" filter="url(#glow)">${circle(cx, cy, radius, 'none', `stroke="${color}" stroke-width="4" stroke-dasharray="6 14"`)}${circle(cx, cy, radius * .76, 'none', `stroke="${color}" stroke-width="2"`)}${marks}</g>`;
}

function scalesArea(x, y, cols, rows, size, palette = 'sapphire', opacity = .75) {
  let out = `<g opacity="${opacity}">`;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = x + c * size * .78 + (r % 2) * size * .39;
      const py = y + r * size * .58;
      out += `<path d="M${f(px)} ${f(py)} Q${f(px + size / 2)} ${f(py + size * .72)} ${f(px + size)} ${f(py)} Q${f(px + size / 2)} ${f(py + size * .28)} ${f(px)} ${f(py)}Z" fill="url(#${palette})" stroke="#bfefff" stroke-opacity=".18" stroke-width="1.5"/>`;
    }
  }
  return out + '</g>';
}

function dragon(body = 'sapphire', x = 450, y = 640, scale = 1, flip = false, close = false) {
  const s = flip ? -scale : scale;
  const eyeColor = body === 'obsidian' ? '#d86cff' : body === 'emerald' ? '#d7ff8a' : '#fff4a8';
  const highlight = body === 'obsidian' ? '#aa8bd8' : body === 'emerald' ? '#9af0c9' : '#9eddf1';
  if (close) {
    let neckScales = '';
    for (let r = 0; r < 9; r++) for (let c = 0; c < 5; c++) {
      const sx = -205 + c * 54 + r * 13, sy = -10 + r * 54;
      neckScales += `<path d="M${sx} ${sy} Q${sx + 27} ${sy + 32} ${sx + 54} ${sy} Q${sx + 27} ${sy + 14} ${sx} ${sy}Z" fill="none" stroke="${highlight}" stroke-opacity=".2" stroke-width="3"/>`;
    }
    return `<g transform="translate(${x} ${y}) scale(${s} ${scale})" filter="url(#fineGrain)">
      <path d="M-105 145 C-245 -30 -365 -225 -420 -390 C-245 -310 -88 -215 50 -55 C5 5 -45 76 -105 145Z" fill="url(#membrane)" stroke="${highlight}" stroke-opacity=".28" stroke-width="9"/>
      <path d="M-352 -338 Q-160 -210 28 -47 M-286 -198 Q-105 -120 22 -20 M-204 -72 Q-82 -52 2 18" fill="none" stroke="${highlight}" stroke-opacity=".25" stroke-width="5"/>
      <path d="M-330 465 C-278 250 -265 20 -90 -88 C32 -163 126 -103 184 -20 C89 40 70 132 52 236 C29 358 -105 475 -330 465Z" fill="url(#${body})" stroke="${highlight}" stroke-opacity=".34" stroke-width="9"/>
      ${neckScales}
      <path d="M44 -90 C132 -188 270 -201 355 -128 L438 -150 L399 -92 L474 -61 L405 -20 C367 42 273 88 165 58 L77 17Z" fill="url(#${body})" stroke="${highlight}" stroke-opacity=".38" stroke-width="8"/>
      <path d="M142 47 Q282 87 407 -21 Q377 96 252 115 Q172 111 142 47Z" fill="#03050a"/>
      <path d="M291 -135 L320 -240 L344 -129 M359 -104 L430 -205 L407 -81 M174 -142 L150 -225 L213 -158" fill="none" stroke="${highlight}" stroke-opacity=".7" stroke-width="13" stroke-linecap="round"/>
      <path d="M393 -68 L480 -32 L401 6" fill="url(#${body})" stroke="${highlight}" stroke-opacity=".3" stroke-width="6"/>
      <ellipse cx="330" cy="-64" rx="24" ry="14" fill="${eyeColor}" filter="url(#glow)"/><path d="M333 -77V-51" stroke="#09030b" stroke-width="7"/>
      <path d="M390 -12 Q421 2 442 -15" fill="none" stroke="#c8e3e8" stroke-opacity=".4" stroke-width="4"/>
    </g>`;
  }
  let bodyScales = '';
  for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) {
    const sx = -115 + c * 42 + r * 8, sy = 22 + r * 34;
    bodyScales += `<path d="M${sx} ${sy} Q${sx + 21} ${sy + 26} ${sx + 42} ${sy} Q${sx + 21} ${sy + 11} ${sx} ${sy}Z" fill="none" stroke="${highlight}" stroke-opacity=".24" stroke-width="2.5"/>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${s} ${scale})" filter="url(#fineGrain)">
    <path d="M-70 14 C-160 -120 -330 -225 -445 -350 C-292 -322 -105 -245 30 -95 C1 -58 -36 -17 -70 14Z" fill="url(#membrane)" stroke="${highlight}" stroke-opacity=".3" stroke-width="9"/>
    <path d="M36 -76 C162 -202 335 -232 457 -275 C371 -132 280 -23 159 61 C125 5 82 -40 36 -76Z" fill="url(#membrane)" stroke="${highlight}" stroke-opacity=".25" stroke-width="8"/>
    <path d="M-405 -324 Q-220 -205 -63 -5 M-330 -225 Q-176 -139 -30 24 M418 -252 Q278 -131 141 52 M340 -126 Q246 -55 153 67" fill="none" stroke="${highlight}" stroke-opacity=".25" stroke-width="5"/>
    <path d="M-250 78 C-190 -49 -26 -90 137 -38 C231 -8 261 90 193 168 C110 257 -61 270 -202 190 C-245 166 -266 125 -250 78Z" fill="url(#${body})" stroke="${highlight}" stroke-opacity=".34" stroke-width="8"/>
    ${bodyScales}
    <path d="M127 -12 C183 -109 255 -140 326 -96 C359 -75 377 -45 391 -12 L474 -24 L414 31 L487 59 L394 79 C354 132 278 153 213 115 L151 76Z" fill="url(#${body})" stroke="${highlight}" stroke-opacity=".36" stroke-width="7"/>
    <path d="M217 111 Q320 148 398 78 Q374 165 287 177 Q232 170 217 111Z" fill="#020409"/>
    <path d="M309 -101 L338 -193 L358 -89 M376 -64 L439 -140 L417 -44" fill="none" stroke="${highlight}" stroke-opacity=".68" stroke-width="11" stroke-linecap="round"/>
    <ellipse cx="342" cy="-39" rx="19" ry="11" fill="${eyeColor}" filter="url(#glow)"/><path d="M344 -49V-29" stroke="#09030b" stroke-width="6"/>
    <path d="M-215 154 C-360 230 -434 337 -527 307 C-428 286 -383 181 -269 107" fill="none" stroke="url(#${body})" stroke-width="38" stroke-linecap="round"/>
    <path d="M-113 204 Q-159 298 -107 357 M63 220 Q26 318 91 358" fill="none" stroke="url(#${body})" stroke-width="28" stroke-linecap="round"/>
    <path d="M-109 350 l-36 28 m38 -22 l8 40 m191 -45 l36 26 m-35 -19 l-4 42" stroke="${highlight}" stroke-opacity=".75" stroke-width="8" stroke-linecap="round"/>
  </g>`;
}

function dragonSkeleton(x, y, scale = 1) {
  let ribs = '';
  for (let i = 0; i < 8; i++) ribs += `<path d="M${i * 22} 0 Q${i * 22 + 30} 62 ${i * 22 + 6} 122" fill="none" stroke="url(#bone)" stroke-width="10" stroke-linecap="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${scale})" opacity=".72" filter="url(#grain)"><path d="M0 0 Q115 -42 250 18 Q315 48 360 12" fill="none" stroke="url(#bone)" stroke-width="18" stroke-linecap="round"/>${ribs}<path d="M348 18 L420 -10 L462 24 L420 54 L362 44Z" fill="none" stroke="url(#bone)" stroke-width="12"/><circle cx="424" cy="22" r="8" fill="#070509"/></g>`;
}

function fireBreath(x, y, rotation = 0, scale = 1) {
  return `<g transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})">
    <path d="M8 5 C82 -52 174 -45 306 -5 C205 14 135 46 28 37 C120 24 190 3 258 -4 C154 -12 88 8 8 5Z" fill="#7d8a91" opacity=".2" filter="url(#soft)"/>
    <path d="M0 0 C78 -39 166 -27 306 0 C192 17 120 43 18 27 C94 14 171 4 248 0 C148 -8 69 18 0 0Z" fill="url(#fire)" filter="url(#glow)"/>
    <path d="M16 4 C86 -19 153 -12 228 0 C146 9 91 26 30 18 C97 8 143 2 202 0Z" fill="#fff3a2" opacity=".78"/>
  </g>`;
}

function ruins() {
  let out = '<g filter="url(#grain)">';
  const columns = [[95, 890, 105, 530], [255, 830, 82, 620], [565, 850, 90, 600], [735, 900, 100, 515]];
  for (const [x, y, w, h] of columns) {
    out += rect(x, y, w, h, 'url(#stone)', 'rx="8"');
    out += rect(x - 18, y - 22, w + 36, 28, '#6e777d');
    for (let k = 0; k < 5; k++) out += line(`M${x + 12} ${y + 55 + k * 90} H${x + w - 10}`, '#aab4b8', 3, 'opacity=".16"');
  }
  out += line('M115 920 Q450 565 785 920', '#86949b', 42, 'opacity=".75"');
  out += line('M125 920 Q450 610 775 920', '#091017', 22);
  return out + '</g>';
}

function skyboundDawn(realistic) {
  const detail = realistic ? `${scalesArea(118, 845, 19, 14, 38, 'sapphire', .24)}${runeRing(450, 890, 250, '#8fe6ff', .2)}` : '';
  return svg(900, 1600, `
    ${rect(0, 0, 900, 1600, 'url(#skyDawn)')}
    ${circle(690, 270, 265, 'url(#sun)', 'filter="url(#deepGlow)"')}
    ${mountains(0, '#20324a', .55)}${mountains(1, '#111a2b', .74)}${mountains(2, '#050a13', .95)}
    ${clouds(930, .58)}${clouds(1190, .8, '#a9c4d0')}
    ${dragon('sapphire', 400, 580, .72, false, false)}
    ${detail}
    ${runeRing(170, 320, 92, '#ffe49b', .45)}
    <g fill="#04060c"><circle cx="450" cy="1235" r="19"/><path d="M424 1390 Q428 1270 450 1250 Q472 1270 476 1390Z"/></g>
    ${rect(0, 0, 900, 1600, 'transparent', 'filter="url(#grain)"')}
  `, sharedDefs);
}

function skyboundRuins(realistic) {
  const detail = realistic ? `${dragonSkeleton(80, 1315, .7)}${scalesArea(540, 190, 10, 9, 32, 'emerald', .38)}` : '';
  return svg(900, 1600, `
    ${rect(0, 0, 900, 1600, 'url(#skyStorm)')}
    ${circle(180, 220, 180, 'url(#sun)', 'opacity=".22"')}
    ${mountains(0, '#1a1730', .58)}${mountains(1, '#090914', .9)}
    ${ruins()}
    ${runeRing(450, 790, 265, '#6ef4c6', .72)}
    ${dragon('emerald', 455, 585, .88, false, true)}
    ${fireBreath(690, 640, 12, .62)}
    ${detail}
    <rect x="0" y="720" width="900" height="620" filter="url(#fog)" opacity=".32"/>
    ${rect(0, 0, 900, 1600, 'transparent', 'filter="url(#grain)"')}
  `, sharedDefs);
}

function skyboundDepths(realistic) {
  let eyes = '';
  for (let i = 0; i < 5; i++) eyes += ellipse(130 + i * 165, 980 + (i % 2) * 55, 17, 8, '#ac68ff', 'filter="url(#glow)" opacity=".55"');
  const nest = `<g transform="translate(90 1325)" filter="url(#grain)"><path d="M0 125 Q160 -25 340 105 Q210 62 58 142Z" fill="#08070a" stroke="#6e6250" stroke-width="9"/><ellipse cx="118" cy="78" rx="34" ry="48" fill="url(#obsidian)" stroke="#b79b65" stroke-width="5"/><ellipse cx="198" cy="61" rx="30" ry="44" fill="url(#obsidian)" stroke="#7bcbe3" stroke-width="5"/><ellipse cx="270" cy="88" rx="32" ry="46" fill="url(#obsidian)" stroke="#b79b65" stroke-width="5"/><path d="M30 126 Q170 78 315 121" fill="none" stroke="#d8b469" stroke-opacity=".42" stroke-width="8"/></g>`;
  const detail = realistic ? `${nest}${scalesArea(20, 110, 24, 18, 38, 'obsidian', .18)}` : '';
  return svg(900, 1600, `
    ${rect(0, 0, 900, 1600, 'url(#skyStorm)')}
    ${circle(735, 625, 245, 'url(#fire)', 'opacity=".17" filter="url(#deepGlow)"')}
    ${circle(450, 210, 240, '#8d64c0', 'opacity=".08" filter="url(#deepGlow)"')}
    ${mountains(0, '#161020', .65)}${mountains(1, '#08060d', .96)}
    <path d="M0 1130 Q220 860 440 1000 Q660 790 900 1120 V1600 H0Z" fill="#010104"/>
    ${eyes}
    ${runeRing(450, 650, 315, '#a36cff', .43)}
    ${dragon('obsidian', 390, 500, 1.05, false, true)}
    ${fireBreath(700, 610, 5, .8)}
    ${detail}
    <rect x="0" y="580" width="900" height="850" filter="url(#fog)" opacity=".54"/>
    <path d="M125 1170 Q450 950 780 1170" fill="none" stroke="#8060a6" stroke-opacity=".2" stroke-width="8" filter="url(#distort)"/>
    ${rect(0, 0, 900, 1600, 'transparent', 'filter="url(#grain)"')}
  `, sharedDefs);
}

function cityBuildings(yBase, count, upper, inverted = false) {
  let out = `<g ${inverted ? 'transform="translate(0 650) scale(1 -1)" opacity=".52"' : ''}>`;
  for (let i = 0; i < count; i++) {
    const w = 54 + (i * 37) % 68;
    const x = -30 + i * 900 / (count - 1);
    const h = 180 + (i * 127) % 460;
    const y = yBase - h;
    out += rect(x, y, w, h, upper ? 'url(#upperCity)' : 'url(#underCity)', `rx="${upper ? 3 : 10}" stroke="${upper ? '#f4d989' : '#34e9ff'}" stroke-opacity="${upper ? .2 : .18}" stroke-width="3"`);
    for (let k = 0; k < Math.floor(h / 55); k++) {
      const color = upper ? '#fff3bd' : ['#00edff', '#ff35bb', '#ffe354'][k % 3];
      out += rect(x + 10, y + 22 + k * 48, Math.max(8, w - 22), 5, color, `opacity="${upper ? .25 : .46}"`);
    }
    if (i % 3 === 0) out += pathEl(`M${x + w / 2} ${y} L${x + w * .68} ${y - 72} L${x + w * .82} ${y}Z`, upper ? '#ead49c' : '#18233d');
  }
  return out + '</g>';
}

function morphCrowd(y, count, intensity = 1) {
  let out = '<g>';
  for (let i = 0; i < count; i++) {
    const x = 25 + i * 850 / Math.max(1, count - 1);
    const h = 55 + (i * 31) % 78;
    const type = i % 5;
    const color = ['#090713', '#10101d', '#180929', '#061a20'][i % 4];
    if (type === 0) out += `<path d="M${x - 20} ${y} Q${x - 28} ${y - h * .55} ${x} ${y - h} Q${x + 28} ${y - h * .55} ${x + 20} ${y}Z" fill="${color}" stroke="#ff42c1" stroke-opacity=".25" stroke-width="3"/>`;
    else if (type === 1) out += `<path d="M${x - 18} ${y} L${x - 8} ${y - h} L${x + 10} ${y - h * .78} L${x + 24} ${y}Z" fill="${color}" stroke="#30efff" stroke-opacity=".24" stroke-width="3"/>`;
    else if (type === 2) out += `<path d="M${x - 23} ${y} C${x - 40} ${y - h * .45} ${x - 8} ${y - h * 1.18} ${x} ${y - h} C${x + 34} ${y - h * .6} ${x + 33} ${y - h * .22} ${x + 21} ${y}Z" fill="${color}"/>`;
    else if (type === 3) out += `<path d="M${x - 16} ${y} L${x - 30} ${y - h * .5} L${x} ${y - h} L${x + 30} ${y - h * .5} L${x + 16} ${y}Z" fill="${color}" stroke="#ffee62" stroke-opacity=".18" stroke-width="3"/>`;
    else out += `<path d="M${x - 18} ${y} Q${x} ${y - h * 1.4} ${x + 18} ${y}Z" fill="${color}"/><circle cx="${x}" cy="${y - h * .72}" r="${9 * intensity}" fill="#ffef64" opacity=".7" filter="url(#glow)"/>`;
  }
  return out + '</g>';
}

function surveillanceCamera(x, y, scale = 1, angle = 0, eye = '#ff2e78') {
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})" filter="url(#fineGrain)">
    <path d="M-95 -48 H55 L116 -5 L55 48 H-95 Q-125 0 -95 -48Z" fill="url(#stone)" stroke="#b9c7d2" stroke-opacity=".38" stroke-width="8"/>
    <ellipse cx="38" cy="0" rx="46" ry="39" fill="#02040b" stroke="#77858f" stroke-width="9"/>
    <circle cx="43" cy="0" r="21" fill="${eye}" filter="url(#glow)"/><circle cx="48" cy="-5" r="7" fill="#fff" opacity=".75"/>
    <path d="M-74 48 L-37 104 H24" fill="none" stroke="#5c6870" stroke-width="15" stroke-linecap="round"/>
  </g>`;
}

function monorail(y, color = '#42efff') {
  let cars = '';
  for (let i = 0; i < 8; i++) cars += `<g transform="translate(${60 + i * 105} ${y})"><path d="M-46 -22 H36 L48 0 L34 23 H-42 Q-55 0 -46 -22Z" fill="#10172a" stroke="${color}" stroke-width="4"/><rect x="-27" y="-11" width="46" height="16" rx="4" fill="${color}" opacity=".42"/></g>`;
  return `<g>${line(`M0 ${y + 38} H900`, '#7686a2', 14, 'opacity=".48"')}${cars}</g>`;
}

function maze(cx, cy, size, color, opacity = .65) {
  let out = `<g opacity="${opacity}" stroke="${color}" fill="none" stroke-width="8" stroke-linecap="square">`;
  for (let r = 0; r < 7; r++) {
    const inset = r * size / 15;
    const gap = 30 + r * 11;
    out += `<path d="M${cx - size / 2 + inset} ${cy - size / 2 + inset} H${cx + size / 2 - inset} V${cy + size / 2 - inset} H${cx - size / 2 + inset} V${cy - gap}"/>`;
  }
  return out + '</g>';
}

function neonMarket(realistic) {
  let signs = '';
  for (let i = 0; i < 15; i++) {
    const x = 20 + (i * 137) % 820, y = 310 + (i * 113) % 620;
    const color = ['#00f2ff', '#ff3abb', '#ffe85c', '#6dff8e', '#9d6cff'][i % 5];
    signs += `<g transform="translate(${x} ${y}) rotate(${(i % 3 - 1) * 6})"><rect width="${58 + i % 4 * 19}" height="${24 + i % 3 * 10}" rx="5" fill="#070616" stroke="${color}" stroke-width="3" filter="url(#glow)"/><path d="M10 9 H${39 + i % 4 * 10} M15 18 H${45 + i % 3 * 8}" stroke="${color}" stroke-width="4"/></g>`;
  }
  const detail = realistic ? `${cityBuildings(1110, 15, false)}${rect(0, 0, 900, 1600, 'url(#scan)', 'opacity=".5"')}` : '';
  return svg(900, 1600, `
    ${rect(0, 0, 900, 1600, 'url(#neonSky)')}
    ${cityBuildings(700, 12, true)}${cityBuildings(1230, 14, false)}
    ${signs}${monorail(770, '#44f5ff')}
    <path d="M0 1210 Q450 1060 900 1210 V1600 H0Z" fill="#05040d"/>
    ${morphCrowd(1450, 22, 1)}
    ${detail}
    <path d="M70 1510 Q450 1180 830 1510" fill="none" stroke="url(#neonMix)" stroke-width="18" opacity=".4" filter="url(#glow)"/>
    ${rect(0, 0, 900, 1600, 'transparent', 'filter="url(#grain)"')}
  `, sharedDefs);
}

function neonBroadcast(realistic) {
  let screens = '';
  for (let i = 0; i < 11; i++) {
    const x = 20 + (i * 159) % 790, y = 170 + (i * 181) % 860;
    const w = 100 + (i % 4) * 35, h = 72 + (i % 3) * 28;
    screens += `<g transform="translate(${x} ${y}) rotate(${i % 2 ? 4 : -5})"><rect width="${w}" height="${h}" rx="7" fill="#080818" stroke="${i % 2 ? '#ff397e' : '#31efff'}" stroke-width="4" opacity=".82"/><ellipse cx="${w / 2}" cy="${h / 2}" rx="${w * .24}" ry="${h * .23}" fill="none" stroke="#ffe864" stroke-width="5"/><circle cx="${w / 2}" cy="${h / 2}" r="${h * .12}" fill="#ff397e" filter="url(#glow)"/></g>`;
  }
  const detail = realistic ? `${cityBuildings(1200, 17, false)}${morphCrowd(1490, 28, 1.2)}` : '';
  return svg(900, 1600, `
    ${rect(0, 0, 900, 1600, 'url(#neonSky)')}
    ${cityBuildings(680, 12, true)}${screens}
    <path d="M20 1270 Q450 920 880 1270 L820 1600 H80Z" fill="#080713" stroke="#ff3b9b" stroke-opacity=".42" stroke-width="8"/>
    ${surveillanceCamera(450, 480, 1.45, 0)}
    <path d="M450 540 L80 1510 H820Z" fill="#ff2e78" opacity=".07"/>
    ${maze(450, 1260, 610, '#31efff', .4)}
    ${detail}
    ${rect(0, 0, 900, 1600, 'url(#scan)', 'opacity=".58"')}
    ${rect(0, 0, 900, 1600, 'transparent', 'filter="url(#grain)"')}
  `, sharedDefs);
}

function neonNoExit(realistic) {
  let blocks = '';
  for (let i = 0; i < 10; i++) {
    const x = 60 + (i * 173) % 780, y = 220 + (i * 239) % 1050;
    const size = 70 + (i % 4) * 34;
    blocks += `<g transform="translate(${x} ${y}) rotate(${i * 17})"><path d="M0 -${size} L${size} -${size / 2} L${size} ${size / 2} L0 ${size} L-${size} ${size / 2} L-${size} -${size / 2}Z" fill="url(#underCity)" stroke="${['#2defff', '#ff39ba', '#ffe45b'][i % 3]}" stroke-opacity=".5" stroke-width="5"/><path d="M0 -${size}V${size} M-${size} -${size / 2}L${size} ${size / 2} M${size} -${size / 2}L-${size} ${size / 2}" stroke="#fff" stroke-opacity=".09" stroke-width="3"/></g>`;
  }
  const detail = realistic ? `${morphCrowd(1510, 24, 1.4)}${rect(0, 500, 900, 800, 'url(#circuit)', 'opacity=".36"')}` : '';
  return svg(900, 1600, `
    ${rect(0, 0, 900, 1600, 'url(#neonSky)')}
    ${cityBuildings(580, 12, true, true)}${cityBuildings(1160, 15, false)}
    ${blocks}${maze(450, 950, 760, '#ff39b7', .54)}
    ${surveillanceCamera(170, 350, .74, 18, '#ffe85d')}${surveillanceCamera(740, 410, .88, -16, '#37efff')}
    <path d="M450 90 Q730 360 450 670 Q170 360 450 90Z" fill="none" stroke="url(#neonMix)" stroke-width="18" opacity=".62" filter="url(#deepGlow)"/>
    ${detail}
    <g transform="translate(450 1220)" fill="#05030c"><path d="M-54 170 Q-90 20 -28 -96 Q0 -132 28 -96 Q90 20 54 170Z"/><path d="M-28 -80 L-112 -150 L-64 -34 M28 -80 L118 -132 L68 -26" stroke="#05030c" stroke-width="25" stroke-linecap="round"/><ellipse cy="-75" rx="18" ry="9" fill="#ffef5c" filter="url(#glow)"/></g>
    ${rect(0, 0, 900, 1600, 'url(#scan)', 'opacity=".76"')}
    ${rect(0, 0, 900, 1600, 'transparent', 'filter="url(#grain)"')}
  `, sharedDefs);
}

function tableSkybound() {
  const shape = 'M115 350 Q170 120 410 92 Q600 30 790 92 Q1030 120 1085 350 Q1030 580 790 608 Q600 670 410 608 Q170 580 115 350Z';
  let runes = '';
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI * 2 / 20, r = 245;
    runes += circle(600 + Math.cos(a) * r, 350 + Math.sin(a) * r * .72, i % 3 ? 6 : 10, i % 2 ? '#a9eaff' : '#ffe59a', 'opacity=".58" filter="url(#glow)"');
  }
  return svg(1200, 700, `${rect(0, 0, 1200, 700, '#030812')}<path d="M75 350 Q10 155 255 60 Q128 250 350 350 Q128 450 255 640 Q10 545 75 350Z" fill="url(#membrane)" stroke="#7bc5df" stroke-opacity=".25" stroke-width="12"/><path d="M1125 350 Q1190 155 945 60 Q1072 250 850 350 Q1072 450 945 640 Q1190 545 1125 350Z" fill="url(#membrane)" stroke="#7bc5df" stroke-opacity=".25" stroke-width="12"/><path d="${shape}" fill="#0c3048" stroke="#70d6f4" stroke-width="34"/>${runes}<ellipse cx="600" cy="350" rx="420" ry="238" fill="#0a2234" stroke="#e8c87d" stroke-opacity=".48" stroke-width="7"/><ellipse cx="600" cy="350" rx="330" ry="194" fill="#081a28" stroke="#a9ecff" stroke-opacity=".34" stroke-width="5"/><ellipse cx="600" cy="350" rx="95" ry="55" fill="none" stroke="#ffe49a" stroke-opacity=".42" stroke-width="6"/>${rect(0, 0, 1200, 700, 'transparent', 'filter="url(#grain)"')}`, sharedDefs);
}

function tableDystopia() {
  const shape = 'M98 135 L340 42 L560 88 L820 35 L1110 150 L1160 395 L1010 630 L720 657 L520 610 L245 665 L38 480Z';
  return svg(1200, 700, `${rect(0, 0, 1200, 700, '#03030a')}<path d="${shape}" fill="url(#underCity)" stroke="url(#neonMix)" stroke-width="28"/><path d="${shape}" fill="url(#circuit)" opacity=".72"/><path d="M128 185 L350 95 L565 130 L810 78 L1065 180 L1110 385 L970 575 L715 610 L515 558 L262 610 L92 455Z" fill="rgba(4,8,20,.82)" stroke="#38efff" stroke-opacity=".28" stroke-width="5"/><path d="M170 470 L330 320 L520 420 L690 220 L930 390 L1050 270" fill="none" stroke="url(#neonMix)" stroke-width="12" opacity=".55" filter="url(#glow)"/><circle cx="600" cy="350" r="74" fill="#070816" stroke="#ff3bb8" stroke-width="7"/><ellipse cx="600" cy="350" rx="35" ry="18" fill="none" stroke="#ffeb66" stroke-width="6"/><circle cx="600" cy="350" r="8" fill="#ff3b79" filter="url(#glow)"/>${rect(0, 0, 1200, 700, 'transparent', 'filter="url(#grain)"')}`, sharedDefs);
}

function cardFrame(inner, strokeA, strokeB) {
  return `${rect(8, 8, 484, 684, '#03050a', 'rx="34"')}<rect x="24" y="24" width="452" height="652" rx="28" fill="${inner}" stroke="${strokeA}" stroke-width="12"/><rect x="45" y="45" width="410" height="610" rx="20" fill="none" stroke="${strokeB}" stroke-width="5" opacity=".72"/>`;
}

function cardbackSkybound(type) {
  const palette = type === 'ember' ? ['#64111b', '#ffb43d', '#ffe6a0'] : type === 'ivory' ? ['#d8d2c2', '#5a6871', '#19222a'] : ['#0a315b', '#72c9e8', '#d4f6ff'];
  let scales = '';
  for (let r = 0; r < 13; r++) for (let c = 0; c < 8; c++) {
    const x = 56 + c * 53 + (r % 2) * 26, y = 70 + r * 43;
    scales += `<path d="M${x} ${y} Q${x + 25} ${y + 36} ${x + 50} ${y} Q${x + 25} ${y + 16} ${x} ${y}Z" fill="${palette[(r + c) % 2]}" fill-opacity=".3" stroke="${palette[1]}" stroke-opacity=".38" stroke-width="2"/>`;
  }
  return svg(500, 700, `${cardFrame('#0a2134', palette[1], '#fff0b3')}${scales}${runeRing(250, 350, 140, '#fff0b3', .9)}<path d="M150 390 Q250 195 350 390 Q295 340 250 470 Q205 340 150 390Z" fill="${palette[1]}" stroke="#fff0b3" stroke-width="7" opacity=".9" filter="url(#glow)"/>`, sharedDefs);
}

function cardbackDystopia(type) {
  const main = type === 'surveillance' ? '#ff397a' : type === 'signal' ? '#ffe85c' : '#2eefff';
  const secondary = type === 'surveillance' ? '#ffe85c' : type === 'signal' ? '#ff39bc' : '#9b68ff';
  return svg(500, 700, `${cardFrame('#070617', main, secondary)}${rect(45, 45, 410, 610, 'url(#circuit)', 'rx="20"')} ${maze(250, 350, 330, main, .72)}<ellipse cx="250" cy="350" rx="98" ry="55" fill="#060611" stroke="${secondary}" stroke-width="10" filter="url(#glow)"/><circle cx="250" cy="350" r="29" fill="${main}"/><circle cx="260" cy="340" r="9" fill="#fff" opacity=".75"/>${rect(45, 45, 410, 610, 'url(#scan)', 'rx="20" opacity=".65"')}`, sharedDefs);
}

const FILES = {
  'skybound-dawn.svg': () => skyboundDawn(false),
  'skybound-ruins.svg': () => skyboundRuins(false),
  'skybound-depths.svg': () => skyboundDepths(false),
  'skybound-dawn-real.svg': () => skyboundDawn(true),
  'skybound-ruins-real.svg': () => skyboundRuins(true),
  'skybound-depths-real.svg': () => skyboundDepths(true),
  'dystopia-market.svg': () => neonMarket(false),
  'dystopia-broadcast.svg': () => neonBroadcast(false),
  'dystopia-maze.svg': () => neonNoExit(false),
  'dystopia-market-real.svg': () => neonMarket(true),
  'dystopia-broadcast-real.svg': () => neonBroadcast(true),
  'dystopia-maze-real.svg': () => neonNoExit(true),
  'table-skybound.svg': tableSkybound,
  'table-dystopia.svg': tableDystopia,
  'cardback-skybound-sapphire.svg': () => cardbackSkybound('sapphire'),
  'cardback-skybound-ember.svg': () => cardbackSkybound('ember'),
  'cardback-skybound-ivory.svg': () => cardbackSkybound('ivory'),
  'cardback-dystopia-cyan.svg': () => cardbackDystopia('cyan'),
  'cardback-dystopia-surveillance.svg': () => cardbackDystopia('surveillance'),
  'cardback-dystopia-signal.svg': () => cardbackDystopia('signal'),
};

fs.mkdirSync(OUT, { recursive: true });
let stale = 0;
for (const [name, draw] of Object.entries(FILES)) {
  const target = path.join(OUT, name);
  const content = draw();
  if (check) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
      console.error('stale: v3/themes/' + name);
      stale++;
    }
  } else {
    fs.writeFileSync(target, content);
  }
}
if (check && stale) process.exit(1);
const digest = crypto.createHash('sha256').update(Object.values(FILES).map(draw => draw()).join('')).digest('hex').slice(0, 12);
console.log(check ? `Expansion art matches generator (${digest})` : `Wrote ${Object.keys(FILES).length} expansion art files (${digest})`);

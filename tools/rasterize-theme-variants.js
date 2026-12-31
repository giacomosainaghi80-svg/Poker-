#!/usr/bin/env node
'use strict';

// Converts the original realistic SVG sources from the theme art generators to WebP.
// No network access or external media is used. Requires the project's existing Playwright/Chromium setup.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'v3', 'themes');
const NAMES = [
  'casino-arrival-real',
  'casino-predators-real',
  'casino-highroller-real',
  'clockwork-calibration-real',
  'clockwork-pressure-real',
  'clockwork-verdict-real',
  'wonderland-tea-real',
  'wonderland-queen-real',
  'wonderland-abyss-real',
  'skybound-dawn-real',
  'skybound-ruins-real',
  'skybound-depths-real',
  'dystopia-market-real',
  'dystopia-broadcast-real',
  'dystopia-maze-real',
];
const check = process.argv.includes('--check');

if (check) {
  let bad = 0;
  for (const name of NAMES) {
    const source = path.join(DIR, name + '.svg');
    const target = path.join(DIR, name + '.webp');
    if (!fs.existsSync(target) || fs.statSync(target).size < 10000 || fs.statSync(target).mtimeMs < fs.statSync(source).mtimeMs) {
      console.error('stale or missing: v3/themes/' + name + '.webp');
      bad++;
    }
  }
  if (bad) process.exit(1);
  console.log('Realistic WebP theme variants are present and current');
  process.exit(0);
}

const childProcess = require('node:child_process');
const os = require('node:os');

let chromium = null;
try {
  ({ chromium } = require('/tmp/pw/node_modules/playwright-core'));
} catch (error) {
  // The command-line Chromium fallback below uses no Node package.
}

const executablePath = path.join(process.env.HOME || '', 'shared', '.cache', 'ms-playwright', 'chromium-1217', 'chrome-linux64', 'chrome');
if (!fs.existsSync(executablePath)) {
  console.error('Chromium is unavailable at ' + executablePath);
  process.exit(2);
}

async function withPlaywright() {
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-zygote'] });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 1600 }, deviceScaleFactor: 1 });
    for (const name of NAMES) {
      const source = fs.readFileSync(path.join(DIR, name + '.svg'), 'utf8');
      const data = await page.evaluate(async ({ source }) => {
        const blob = new Blob([source], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        try {
          const image = new Image();
          image.decoding = 'sync';
          await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
          const canvas = document.createElement('canvas');
          canvas.width = 900;
          canvas.height = 1600;
          const context = canvas.getContext('2d', { alpha: false });
          context.fillStyle = '#020304';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/webp', 0.9);
        } finally { URL.revokeObjectURL(url); }
      }, { source });
      writeData(name, data);
    }
  } finally { await browser.close(); }
}

function writeData(name, data) {
  const comma = data.indexOf(',');
  if (!data.startsWith('data:image/webp') || comma < 0) throw new Error('Browser did not produce WebP for ' + name);
  const target = path.join(DIR, name + '.webp');
  fs.writeFileSync(target, Buffer.from(data.slice(comma + 1), 'base64'));
  console.log(path.relative(ROOT, target) + ' ' + fs.statSync(target).size + ' bytes');
}

function withChromiumCli() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-theme-webp-'));
  try {
    for (const name of NAMES) {
      const source = fs.readFileSync(path.join(DIR, name + '.svg'), 'utf8');
      const html = `<!doctype html><meta charset="utf-8"><pre id="out">working</pre><script>\nconst source=${JSON.stringify(source)};\nconst blob=new Blob([source],{type:'image/svg+xml'}),url=URL.createObjectURL(blob),image=new Image();\nimage.onload=()=>{const c=document.createElement('canvas');c.width=900;c.height=1600;const x=c.getContext('2d',{alpha:false});x.fillStyle='#020304';x.fillRect(0,0,900,1600);x.drawImage(image,0,0,900,1600);document.getElementById('out').textContent=c.toDataURL('image/webp',.9);document.title='done';URL.revokeObjectURL(url)};\nimage.src=url;<\/script>`;
      const file = path.join(tmp, name + '.html');
      fs.writeFileSync(file, html);
      const output = childProcess.execFileSync(executablePath, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-zygote', '--run-all-compositor-stages-before-draw', '--virtual-time-budget=5000', '--dump-dom', 'file://' + file], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
      const match = output.match(/<pre id="out">(data:image\/webp;base64,[A-Za-z0-9+/=]+)<\/pre>/);
      if (!match) throw new Error('Chromium did not finish WebP conversion for ' + name);
      writeData(name, match[1]);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

(chromium ? withPlaywright() : Promise.resolve().then(withChromiumCli)).catch((error) => { console.error(error.stack || error); process.exit(1); });

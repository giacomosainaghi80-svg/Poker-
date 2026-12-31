#!/usr/bin/env node
'use strict';
// Render the custom All-in Show families without Firebase. Requires playwright-core in /tmp/pw and local Chromium.
const { chromium } = require('/tmp/pw/node_modules/playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'v3');
const BASE = 'http://local.test/Poker-/v3/';
const OUT = process.env.OUT || '/tmp/poker-scenic-shots';
const SIZES = (process.env.SIZES || '390x844,844x390').split(',').map(value => value.split('x').map(Number));
const FAMILIES = (process.env.FAMILIES || 'casino,comic,underground,wonderland,arcana,clockwork,grimoire,dystopia').split(',');
const MOMENTS = (process.env.MOMENTS || 'allin,final').split(',');
const LEVEL = Math.max(1, Math.min(3, Number(process.env.LEVEL || 2)));
const serve = route => {
  const url = new URL(route.request().url());
  const rel = decodeURIComponent(url.pathname.replace(/^\/Poker-\/v3\//, '')) || 'index.html';
  const file = path.join(DIR, rel);
  if (!file.startsWith(DIR + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
  const type = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.png':'image/png','.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' }[path.extname(file)] || 'application/octet-stream';
  return route.fulfill({ contentType:type, body:fs.readFileSync(file) });
};
(async () => {
  fs.rmSync(OUT, { recursive:true, force:true }); fs.mkdirSync(OUT, { recursive:true });
  const browser = await chromium.launch({ executablePath:path.join(process.env.HOME, 'shared/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome'), args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-zygote'] });
  const report = [];
  for (const [width,height] of SIZES) for (const family of FAMILIES) for (const moment of MOMENTS) {
    const context = await browser.newContext({ viewport:{ width,height }, isMobile:true, hasTouch:true, serviceWorkers:'block' });
    await context.route(BASE + '**', serve);
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(BASE + 'cash.html?mode=dealt&test=1', { waitUntil:'load' });
    await page.evaluate(({ family, moment, level }) => {
      PokerChaos.setLevel(level); PokerChaos.setScenic({ family, variant:{ casino:0, comic:1, underground:2, wonderland:0, arcana:1, clockwork:2, grimoire:0, dystopia:1 }[family], hand:7 });
      let event;
      if (moment === 'allin') event = { type:'allin' };
      else if (moment === 'creator') { const cards=[37,13]; event={ type:'famous', name:'GIACOMO', fam:PokerChaos.famous(cards), cards, preflop:true }; }
      else event = { type:'final', name:'GIACOMO', tier:{ name:'FULL HOUSE', color:'#e9bd62', emoji:['✨'], lines:['The table belongs to {name}.'], power:7 }, cat:6, importance:88, cards:[48,49] };
      PokerChaos.play([event], { cardName:() => '' });
    }, { family, moment, level:LEVEL });
    await page.waitForTimeout(moment === 'allin' ? 650 : 1500);
    const file = `${width}x${height}-${family}-${moment}-l${LEVEL}.png`;
    await page.screenshot({ path:path.join(OUT, file) });
    report.push({ width,height,family,moment,level:LEVEL,errors });
    await context.close();
  }
  await browser.close(); fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  const failures = report.filter(item => item.errors.length);
  console.log(`Scenic screenshots: ${report.length}; page errors: ${failures.length}; ${OUT}`);
  if (failures.length) { console.error(failures); process.exit(1); }
})().catch(error => { console.error(error); process.exit(1); });

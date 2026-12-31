#!/usr/bin/env node
'use strict';

// Generates the six approved Private Casino and Clockwork visual variants.
// Each variant has a clean cinematic-vector source and a richer realistic SVG source.
// `rasterize-theme-variants.js` converts the realistic sources to local WebP files.
// All geometry is original and procedural; there are no external images or fonts.

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const OUT = path.join(__dirname, '..', 'v3', 'themes');
const W = 900;
const H = 1600;
const f = (n) => +Number(n).toFixed(1);
const svg = (body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>\n`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const ellipse = (cx, cy, rx, ry, fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const line = (d, stroke, width, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;

const C = {
  black: '#030508', glass: '#0a1520', green: '#0c4b36', green2: '#176b4d', gold: '#d6b36b', gold2: '#ffe1a0', ox: '#541018', ivory: '#f4eddf', marble: '#111316', blue: '#80a9ce',
};
const K = {
  black: '#030406', steel: '#0b1016', steel2: '#17212a', oxide: '#263b4c', brass: '#bd7e2a', brass2: '#f0c36c', cyan: '#94dce7', ivory: '#ebe2ce', red: '#ff4b3a',
};

const commonRealDefs = `
  <filter id="grain" x="-20%" y="-20%" width="140%" height="140%">
    <feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="4" seed="29" result="n"/>
    <feColorMatrix in="n" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 .12 0"/>
    <feBlend in="SourceGraphic" mode="soft-light"/>
  </filter>
  <filter id="blur12"><feGaussianBlur stdDeviation="12"/></filter>
  <filter id="blur30"><feGaussianBlur stdDeviation="30"/></filter>
  <filter id="shadow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur in="SourceAlpha" stdDeviation="13" result="b"/><feOffset dy="14" result="o"/><feColorMatrix in="o" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .65 0"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <linearGradient id="vignette" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".34"/><stop offset=".28" stop-color="#000" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".72"/></linearGradient>
`;

function city(simple = true) {
  let out = '';
  const towers = [[-20,440,115],[80,330,92],[165,400,120],[270,250,105],[370,350,85],[445,230,135],[575,390,88],[650,285,120],[755,370,105],[835,260,95]];
  towers.forEach(([x, top, w], index) => {
    const fill = simple ? (index % 2 ? '#05090d' : '#070c11') : `url(#tower${index % 3})`;
    out += rect(x, top, w, 660 - top, fill);
    for (let y = top + 28; y < 635; y += 38) {
      for (let xx = x + 15; xx < x + w - 12; xx += 25) {
        if (((xx + y + index * 17) % 5) < 1.7) out += rect(xx, y, simple ? 7 : 9, simple ? 12 : 16, simple ? C.gold : `url(#windowGlow)`, `opacity="${simple ? .45 : .68}"`);
      }
    }
  });
  return out;
}

function penthouseWindow(real = false) {
  const frames = [0,225,450,675,900].map(x => rect(x - 3, 92, 6, 650, real ? '#38414a' : '#263442')).join('');
  return `<g>${rect(25,90,850,655,'none',`rx="18" stroke="${real ? '#46515c' : '#263442'}" stroke-width="7"`)}${city(!real)}${frames}${rect(25,90,850,655,real ? 'url(#glassReal)' : 'rgba(106,150,185,.035)',`rx="18"`)}</g>`;
}

function casinoLamp(real = false) {
  const glow = real ? 'url(#lampReal)' : C.gold2;
  return `<g filter="url(#${real ? 'shadow' : 'lampGlow'})">${rect(130,110,640,10,C.gold,'rx="5"')}${[240,450,660].map((x,i)=>`${rect(x-3,118,6,i===1?66:92,C.gold)}${rect(x-76,i===1?181:205,152,8,glow,'rx="4"')}`).join('')}</g>`;
}

function marbleFloor(real = false) {
  let veins = '';
  for (let i=0;i<13;i++) {
    const y=770+i*70;
    veins += line(`M-80 ${y} C120 ${y-80} 280 ${y+85} 455 ${y-15} S760 ${y+70} 980 ${y-35}`,real?'rgba(223,198,145,.18)':'rgba(214,179,107,.08)',real?2.6:1.6);
  }
  return `<g>${rect(0,700,900,900,real?'url(#marbleReal)':C.marble)}${veins}</g>`;
}

function casinoTable(real = false, y = 1130, scale = 1) {
  const rx=500*scale, ry=230*scale;
  return `<g filter="url(#${real ? 'shadow' : 'tableShadow'})">${ellipse(450,y,rx+18,ry+18,real?'url(#woodReal)':'#261108')}${ellipse(450,y,rx,ry,real?'url(#feltReal)':'url(#felt)')}${ellipse(450,y,rx-34,ry-29,'none',`stroke="${real?'rgba(255,226,160,.32)':'rgba(214,179,107,.35)'}" stroke-width="${real?4:3}"`)}</g>`;
}

function chair(x,y,s=1,real=false) {
  const fill=real?'url(#leatherReal)':'#050608';
  return `<g filter="${real?'url(#shadow)':''}"><path d="M${f(x-68*s)} ${f(y+140*s)} Q${f(x-78*s)} ${f(y-30*s)} ${x} ${f(y-50*s)} Q${f(x+78*s)} ${f(y-30*s)} ${f(x+68*s)} ${f(y+140*s)}Z" fill="${fill}" stroke="rgba(214,179,107,.18)" stroke-width="3"/><ellipse cx="${x}" cy="${f(y-76*s)}" rx="${f(42*s)}" ry="${f(47*s)}" fill="#030405"/></g>`;
}

function chips(real=false, high=false) {
  let out='';
  const stacks=high?[[320,1040,10,'#7c121e'],[382,1018,13,'#111'],[450,995,17,'#173e77'],[520,1022,12,'#7c121e'],[582,1042,9,'#111']]:[[405,1075,5,'#7c121e'],[455,1062,7,'#173e77'],[510,1076,4,'#111']];
  stacks.forEach(([x,y,n,color])=>{for(let i=0;i<n;i++)out+=`<ellipse cx="${x}" cy="${y-i*8}" rx="28" ry="9" fill="${color}" stroke="${real?'#f5deb0':C.gold}" stroke-width="3"${real?' filter="url(#shadow)"':''}/>`;});
  return `<g>${out}</g>`;
}

function sharkReflection(x,y,s,flip=false,real=false) {
  return `<g transform="translate(${x} ${y}) scale(${flip?-s:s} ${s})" opacity="${real?.7:.45}"><path d="M-115 42 Q-48 20 0-92 Q28-20 116 42 Q35 24-115 42Z" fill="${real?'url(#finReal)':'#020305'}"/><path d="M0-92 Q28-20 116 42" fill="none" stroke="${C.gold}" stroke-opacity="${real?.48:.28}" stroke-width="3"/></g>`;
}

const casinoVectorDefs = `
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#020408"/><stop offset=".62" stop-color="#0b1722"/><stop offset="1" stop-color="#04070a"/></linearGradient>
  <radialGradient id="felt"><stop stop-color="${C.green2}"/><stop offset=".7" stop-color="${C.green}"/><stop offset="1" stop-color="#031c13"/></radialGradient>
  <filter id="lampGlow" x="-30%" y="-300%" width="160%" height="700%"><feGaussianBlur stdDeviation="8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="tableShadow"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-opacity=".7"/></filter>
  <radialGradient id="spot"><stop stop-color="#fff0c2" stop-opacity=".5"/><stop offset=".45" stop-color="#d6b36b" stop-opacity=".12"/><stop offset="1" stop-color="#d6b36b" stop-opacity="0"/></radialGradient>
`;

const casinoRealDefs = commonRealDefs + `
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#010205"/><stop offset=".5" stop-color="#091722"/><stop offset="1" stop-color="#030406"/></linearGradient>
  <linearGradient id="tower0"><stop stop-color="#020508"/><stop offset=".6" stop-color="#0b1117"/><stop offset="1" stop-color="#020305"/></linearGradient>
  <linearGradient id="tower1"><stop stop-color="#05070a"/><stop offset=".4" stop-color="#111820"/><stop offset="1" stop-color="#030405"/></linearGradient>
  <linearGradient id="tower2"><stop stop-color="#020305"/><stop offset=".55" stop-color="#09131c"/><stop offset="1" stop-color="#010203"/></linearGradient>
  <radialGradient id="windowGlow"><stop stop-color="#fff6ce"/><stop offset=".45" stop-color="#d8ae5c"/><stop offset="1" stop-color="#754512"/></radialGradient>
  <linearGradient id="glassReal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#9ec5df" stop-opacity=".1"/><stop offset=".34" stop-color="#fff" stop-opacity=".015"/><stop offset=".36" stop-color="#d6ecff" stop-opacity=".12"/><stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#7399ba" stop-opacity=".07"/></linearGradient>
  <linearGradient id="lampReal"><stop stop-color="#fff8d6"/><stop offset=".45" stop-color="#f0c978"/><stop offset="1" stop-color="#8a581b"/></linearGradient>
  <radialGradient id="feltReal"><stop stop-color="#1b7556"/><stop offset=".48" stop-color="#0e5039"/><stop offset=".82" stop-color="#072d21"/><stop offset="1" stop-color="#02120d"/></radialGradient>
  <linearGradient id="woodReal"><stop stop-color="#120705"/><stop offset=".25" stop-color="#6e3218"/><stop offset=".45" stop-color="#1d0a06"/><stop offset=".68" stop-color="#8a4b24"/><stop offset="1" stop-color="#140805"/></linearGradient>
  <linearGradient id="marbleReal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#08090b"/><stop offset=".42" stop-color="#1b1d20"/><stop offset=".65" stop-color="#0d0e10"/><stop offset="1" stop-color="#25272a"/></linearGradient>
  <linearGradient id="leatherReal"><stop stop-color="#050506"/><stop offset=".45" stop-color="#35151a"/><stop offset=".62" stop-color="#12090b"/><stop offset="1" stop-color="#020203"/></linearGradient>
  <linearGradient id="finReal"><stop stop-color="#010203"/><stop offset=".55" stop-color="#15191d"/><stop offset="1" stop-color="#020304"/></linearGradient>
  <radialGradient id="spot"><stop stop-color="#fff4c9" stop-opacity=".75"/><stop offset=".4" stop-color="#d6b36b" stop-opacity=".22"/><stop offset="1" stop-color="#d6b36b" stop-opacity="0"/></radialGradient>
`;

function casinoArrival(real=false) {
  const defs=real?casinoRealDefs:casinoVectorDefs;
  const sky=rect(0,0,W,H,'url(#sky)');
  const room=marbleFloor(real)+penthouseWindow(real)+casinoLamp(real);
  const pool=ellipse(450,1050,330,660,'url(#spot)',real?'filter="url(#blur12)"':'');
  const furniture=chair(160,945,1.05,real)+chair(740,945,1.05,real)+casinoTable(real,1240,.92)+chips(real,false);
  return svg(`${sky}${room}${pool}${furniture}${real?rect(0,0,W,H,'url(#vignette)'):' '}`,defs);
}

function casinoPredators(real=false) {
  const defs=real?casinoRealDefs:casinoVectorDefs;
  const shadows=`${sharkReflection(20,910,1.25,false,real)}${sharkReflection(880,760,.92,true,real)}${sharkReflection(450,1430,1.55,false,real)}`;
  const glassEyes=`<g opacity="${real?.42:.24}">${ellipse(165,515,78,15,C.gold2,real?'filter="url(#blur12)"':'')}${ellipse(735,515,78,15,C.gold2,real?'filter="url(#blur12)"':'')}</g>`;
  const room=rect(0,0,W,H,'url(#sky)')+marbleFloor(real)+penthouseWindow(real)+casinoLamp(real)+ellipse(450,980,280,600,'url(#spot)',real?'filter="url(#blur30)"':'')+casinoTable(real,1225,.95)+chair(130,920,1.25,real)+chair(770,920,1.25,real);
  return svg(`${room}${shadows}${glassEyes}${real?rect(0,0,W,H,'url(#vignette)'):''}`,defs);
}

function casinoHighRoller(real=false) {
  const defs=real?casinoRealDefs:casinoVectorDefs;
  const frame=`<path d="M85 210 H815 M85 210 V1390 M815 210 V1390" stroke="${C.gold}" stroke-opacity="${real?.45:.3}" stroke-width="4" fill="none"/>`;
  const room=rect(0,0,W,H,'url(#sky)')+marbleFloor(real)+penthouseWindow(real)+casinoLamp(real);
  const light=ellipse(450,870,360,760,'url(#spot)',real?'filter="url(#blur12)"':'');
  const table=casinoTable(real,1190,1.08)+chips(real,true)+chair(450,1370,1.45,real);
  const fin=sharkReflection(790,920,.72,true,real);
  return svg(`${room}${light}${frame}${table}${fin}${real?rect(0,0,W,H,'url(#vignette)'):''}`,defs);
}

function gear(cx,cy,r,teeth,real=false,opacity=1) {
  let pts=[];
  for(let i=0;i<teeth;i++){
    const a=i*Math.PI*2/teeth, step=Math.PI*2/teeth;
    [[a,r*.82],[a+step*.16,r],[a+step*.52,r],[a+step*.7,r*.82]].forEach(([t,rr])=>pts.push(`${f(cx+Math.cos(t)*rr)},${f(cy+Math.sin(t)*rr)}`));
  }
  const fill=real?'url(#brassReal)':K.brass;
  return `<g opacity="${opacity}"${real?' filter="url(#shadow)"':''}><polygon points="${pts.join(' ')}" fill="${fill}"/><circle cx="${cx}" cy="${cy}" r="${f(r*.57)}" fill="${real?'url(#steelReal)':K.steel}"/><circle cx="${cx}" cy="${cy}" r="${f(r*.38)}" fill="none" stroke="${K.brass2}" stroke-width="${f(r*.08)}"/><circle cx="${cx}" cy="${cy}" r="${f(r*.1)}" fill="${K.cyan}"/></g>`;
}

function gauge(x,y,r,value,real=false) {
  let ticks='';
  for(let i=0;i<15;i++){
    const a=(-220+i*(260/14))*Math.PI/180;
    ticks+=line(`M${f(x+Math.cos(a)*r*.72)} ${f(y+Math.sin(a)*r*.72)} L${f(x+Math.cos(a)*r*.9)} ${f(y+Math.sin(a)*r*.9)}`,'#171717',real?3:2);
  }
  const a=value;
  return `<g${real?' filter="url(#shadow)"':''}>${ellipse(x,y,r+9,r+9,real?'url(#brassReal)':K.brass)}${ellipse(x,y,r,r,real?'url(#enamelReal)':K.ivory)}${ticks}${line(`M${x} ${y} L${f(x+Math.cos(a)*r*.78)} ${f(y+Math.sin(a)*r*.78)}`,'#111',real?7:5,'stroke-linecap="round"')}<circle cx="${x}" cy="${y}" r="7" fill="${K.red}"/></g>`;
}

function pipe(d,w,real=false){return `${line(d,real?'url(#pipeReal)':K.oxide,w+10,'stroke-linecap="round"')}${line(d,real?'url(#brassReal)':K.brass,w/3,'stroke-linecap="round" opacity=".72"')}`;}

const clockVectorDefs=`
  <radialGradient id="clockSky"><stop stop-color="#17212a"/><stop offset=".58" stop-color="#07090c"/><stop offset="1" stop-color="#020305"/></radialGradient>
  <radialGradient id="core"><stop stop-color="#2a1908"/><stop offset=".55" stop-color="#090806"/><stop offset="1" stop-color="#030405"/></radialGradient>
  <filter id="tableShadow"><feDropShadow dx="0" dy="16" stdDeviation="16" flood-opacity=".7"/></filter>
  <radialGradient id="cyanGlow"><stop stop-color="#d8fbff" stop-opacity=".8"/><stop offset=".35" stop-color="#94dce7" stop-opacity=".35"/><stop offset="1" stop-color="#94dce7" stop-opacity="0"/></radialGradient>
`;
const clockRealDefs=commonRealDefs+`
  <radialGradient id="clockSky"><stop stop-color="#1d2934"/><stop offset=".42" stop-color="#0a0f15"/><stop offset="1" stop-color="#010203"/></radialGradient>
  <radialGradient id="core"><stop stop-color="#4a2c0b"/><stop offset=".38" stop-color="#15100a"/><stop offset=".75" stop-color="#050608"/><stop offset="1" stop-color="#010203"/></radialGradient>
  <linearGradient id="brassReal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4d2a08"/><stop offset=".2" stop-color="#e2a949"/><stop offset=".38" stop-color="#6e3b0c"/><stop offset=".58" stop-color="#f5d282"/><stop offset=".8" stop-color="#8a5417"/><stop offset="1" stop-color="#321a05"/></linearGradient>
  <linearGradient id="steelReal"><stop stop-color="#05080b"/><stop offset=".33" stop-color="#3b4a55"/><stop offset=".55" stop-color="#10161c"/><stop offset=".8" stop-color="#667681"/><stop offset="1" stop-color="#070a0d"/></linearGradient>
  <linearGradient id="pipeReal"><stop stop-color="#071018"/><stop offset=".45" stop-color="#4d6578"/><stop offset=".62" stop-color="#172630"/><stop offset="1" stop-color="#060a0d"/></linearGradient>
  <radialGradient id="enamelReal"><stop stop-color="#fff8e9"/><stop offset=".7" stop-color="#ded2ba"/><stop offset="1" stop-color="#8e826b"/></radialGradient>
  <radialGradient id="cyanGlow"><stop stop-color="#effeff" stop-opacity=".95"/><stop offset=".24" stop-color="#94dce7" stop-opacity=".62"/><stop offset=".62" stop-color="#53aeba" stop-opacity=".2"/><stop offset="1" stop-color="#94dce7" stop-opacity="0"/></radialGradient>
  <linearGradient id="chamberReal" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#030405"/><stop offset=".18" stop-color="#53606a"/><stop offset=".33" stop-color="#10151a"/><stop offset=".5" stop-color="#6d7b84"/><stop offset=".68" stop-color="#11171c"/><stop offset=".84" stop-color="#4e5a62"/><stop offset="1" stop-color="#030405"/></linearGradient>
`;

function mechanismBase(real=false) {
  const defs=real?clockRealDefs:clockVectorDefs;
  const bg=rect(0,0,W,H,'url(#clockSky)');
  let dust='';for(let i=0;i<160;i++)dust+=`<circle cx="${(i*211)%W}" cy="${(i*137)%H}" r="${i%3?1.1:1.8}" fill="#fff" opacity="${.025+(i%5)*.012}"/>`;
  const pipes=pipe('M-40 245 H170 Q210 245 210 290 V530 Q210 565 250 565 H305',24,real)+pipe('M940 315 H730 Q690 315 690 355 V570 Q690 605 650 605 H600',24,real)+pipe('M-30 1280 H145 Q185 1280 185 1238 V1010 Q185 970 230 970 H285',18,real)+pipe('M930 1350 H755 Q715 1350 715 1310 V1060 Q715 1020 670 1020 H620',18,real);
  return {defs,bg,dust,pipes};
}

function ring(cx,cy,r,real=false,heavy=false){
  let ticks='';for(let i=0;i<48;i++){const a=i*7.5*Math.PI/180;const inner=r-(i%4===0?42:25);ticks+=line(`M${f(cx+Math.cos(a)*inner)} ${f(cy+Math.sin(a)*inner)} L${f(cx+Math.cos(a)*r)} ${f(cy+Math.sin(a)*r)}`,i%4===0?K.brass2:K.brass,i%4===0?8:5);}
  return `<g${real?' filter="url(#shadow)"':''}>${ellipse(cx,cy,r+12,r+12,'none',`stroke="${real?'url(#steelReal)':K.oxide}" stroke-width="${heavy?28:18}"`)}${ticks}${ellipse(cx,cy,r*.7,r*.7,'none',`stroke="${K.cyan}" stroke-opacity=".38" stroke-width="4" stroke-dasharray="4 16"`)}</g>`;
}

function cardRail(y,real=false){return `<g${real?' filter="url(#shadow)"':''}>${rect(120,y,660,34,real?'url(#steelReal)':K.oxide,'rx="17"')}${rect(160,y+7,580,8,K.cyan,'rx="4" opacity=".62"')}<rect x="380" y="${y-130}" width="140" height="196" rx="16" fill="${real?'url(#enamelReal)':K.ivory}" stroke="${real?'url(#brassReal)':K.brass}" stroke-width="10"/><path d="M450 ${y-98} L480 ${y-48} L450 ${y+2} L420 ${y-48}Z" fill="${K.brass2}"/></g>`;}

function human(real=false){return `<g fill="#010203"${real?' filter="url(#shadow)"':''}><ellipse cx="450" cy="1115" rx="24" ry="27"/><path d="M412 1265 Q416 1154 450 1138 Q484 1154 488 1265Z"/></g>`;}

function clockCalibration(real=false){
  const b=mechanismBase(real);
  const core=ellipse(450,650,310,310,'url(#core)')+ring(450,650,355,real,true)+ring(450,650,235,real,false)+cardRail(690,real);
  const gauges=gauge(220,155,72,-2.35,real)+gauge(680,155,72,-.78,real);
  const gears=gear(95,520,95,18,real,.75)+gear(805,500,110,20,real,.72)+gear(760,1250,85,16,real,.55);
  return svg(`${b.bg}${b.dust}${b.pipes}${gears}${core}${gauges}${human(real)}${real?rect(0,0,W,H,'url(#vignette)'):''}`,b.defs);
}

function clockPressure(real=false){
  const b=mechanismBase(real);
  const core=ellipse(450,720,340,340,'url(#core)')+ring(450,720,375,real,true)+ring(450,720,260,real,false);
  const clamp=`<g${real?' filter="url(#shadow)"':''}><path d="M30 660 H330 L400 720 L330 780 H30Z" fill="${real?'url(#steelReal)':K.steel2}" stroke="${K.brass}" stroke-width="10"/><path d="M870 660 H570 L500 720 L570 780 H870Z" fill="${real?'url(#steelReal)':K.steel2}" stroke="${K.brass}" stroke-width="10"/>${rect(392,620,116,202,real?'url(#enamelReal)':K.ivory,'rx="14" stroke="'+K.red+'" stroke-width="7"')}</g>`;
  const gauges=gauge(175,170,78,-.35,real)+gauge(450,145,68,-1.55,real)+gauge(725,170,78,-2.8,real);
  const gears=gear(115,1110,120,20,real,.76)+gear(785,1160,135,22,real,.75)+gear(85,395,72,14,real,.5)+gear(815,390,72,14,real,.5);
  const pressure=ellipse(450,720,320,320,'url(#cyanGlow)',real?'filter="url(#blur30)"':'');
  return svg(`${b.bg}${b.dust}${b.pipes}${gears}${pressure}${core}${clamp}${gauges}${human(real)}${real?rect(0,0,W,H,'url(#vignette)'):''}`,b.defs);
}

function clockVerdict(real=false){
  const b=mechanismBase(real);
  const doors=`<g${real?' filter="url(#shadow)"':''}><path d="M70 360 H440 V1190 H70 Q15 775 70 360Z" fill="${real?'url(#chamberReal)':K.steel2}" stroke="${K.brass}" stroke-width="12"/><path d="M830 360 H460 V1190 H830 Q885 775 830 360Z" fill="${real?'url(#chamberReal)':K.steel2}" stroke="${K.brass}" stroke-width="12"/></g>`;
  const chamber=ellipse(450,760,310,520,'url(#cyanGlow)',real?'filter="url(#blur30)"':'')+ring(450,760,330,real,true)+ring(450,760,215,real,false);
  const cards=`<g${real?' filter="url(#shadow)"':''}><g transform="translate(388 690) rotate(-8)">${rect(-70,-98,140,196,real?'url(#enamelReal)':K.ivory,'rx="15" stroke="'+K.brass2+'" stroke-width="8"')}<path d="M0-48 C-48-12-28 27 0 8 C28 27 48-12 0-48Z M-10 51 L0 7 L10 51Z" fill="#111820"/></g><g transform="translate(512 690) rotate(8)">${rect(-70,-98,140,196,real?'url(#enamelReal)':K.ivory,'rx="15" stroke="'+K.brass2+'" stroke-width="8"')}<path d="M0 43 C-46 12-27-28 0-6 C27-28 46 12 0 43Z" fill="#a5192d"/></g></g>`;
  const gauges=gauge(180,175,68,-1.2,real)+gauge(720,175,68,-1.95,real);
  const gears=gear(100,1320,105,18,real,.62)+gear(800,1320,105,18,real,.62);
  return svg(`${b.bg}${b.dust}${b.pipes}${gears}${chamber}${doors}${cards}${gauges}${human(real)}${real?rect(0,0,W,H,'url(#vignette)'):''}`,b.defs);
}

const FILES={
  'casino-arrival.svg':()=>casinoArrival(false),
  'casino-predators.svg':()=>casinoPredators(false),
  'casino-highroller.svg':()=>casinoHighRoller(false),
  'clockwork-calibration.svg':()=>clockCalibration(false),
  'clockwork-pressure.svg':()=>clockPressure(false),
  'clockwork-verdict.svg':()=>clockVerdict(false),
  'casino-arrival-real.svg':()=>casinoArrival(true),
  'casino-predators-real.svg':()=>casinoPredators(true),
  'casino-highroller-real.svg':()=>casinoHighRoller(true),
  'clockwork-calibration-real.svg':()=>clockCalibration(true),
  'clockwork-pressure-real.svg':()=>clockPressure(true),
  'clockwork-verdict-real.svg':()=>clockVerdict(true),
};

const check=process.argv.includes('--check');
let stale=0;
fs.mkdirSync(OUT,{recursive:true});
for(const [name,draw] of Object.entries(FILES)){
  const file=path.join(OUT,name),text=draw();
  if(check){
    if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==text){console.error('stale: v3/themes/'+name);stale++;}
  }else fs.writeFileSync(file,text);
}
if(check&&stale)process.exit(1);
const digest=crypto.createHash('sha256').update(Object.keys(FILES).map(name=>FILES[name]()).join('')).digest('hex').slice(0,12);
console.log(check?'Theme variants match generator ('+digest+')':'Wrote '+Object.keys(FILES).length+' original theme variant SVG files ('+digest+')');

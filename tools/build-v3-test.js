#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),source=path.join(root,'v3'),target=path.join(root,'v3-test'),check=process.argv.includes('--check');
const binary=new Set(['.png','.jpg','.jpeg','.gif','.webp']);
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(dir,entry.name)):[path.join(dir,entry.name)]);}
function replaceOne(text,oldValue,newValue,label){if(!text.includes(oldValue))throw new Error('missing '+label);return text.replace(oldValue,newValue);}
function build(dest){
 fs.rmSync(dest,{recursive:true,force:true});fs.cpSync(source,dest,{recursive:true});
 fs.rmSync(path.join(dest,'theme-expansion-handoff-2026-12-31'),{recursive:true,force:true});
 for(const file of walk(dest)){
  if(binary.has(path.extname(file).toLowerCase()))continue;
  let text=fs.readFileSync(file,'utf8');
  text=text.replaceAll('pokerScoreV3P','pokerScoreV3TestP').replaceAll('pokerShareV3P','pokerShareV3TestP').replaceAll('pokerV3','pokerV3Test').replaceAll('Poker Score V3','Poker Score V3 Test');
  fs.writeFileSync(file,text);
 }
 let sw=fs.readFileSync(path.join(dest,'sw.js'),'utf8');
 sw=sw.replace(/poker-score-v3-shell-\d+/g,'poker-score-v3-test-shell-2').replaceAll("startsWith('poker-score-v3-shell-')","startsWith('poker-score-v3-test-shell-')").replaceAll("url.pathname.includes('/v3/')","url.pathname.includes('/v3-test/')");fs.writeFileSync(path.join(dest,'sw.js'),sw);
 let manifest=fs.readFileSync(path.join(dest,'manifest.webmanifest'),'utf8').replaceAll('Poker Score V3 Test Test','Poker Score V3 Test').replace('"Poker V3"','"Poker Test"');fs.writeFileSync(path.join(dest,'manifest.webmanifest'),manifest);
 let home=fs.readFileSync(path.join(dest,'src/home.js'),'utf8');
 const bot=`  {\n    href: 'cash.html?mode=dealt&test=1',\n    icon: '🧪',\n    title: 'Test with three bots',\n    description: 'Try actions, all-ins, Run it twice, and straddles locally. Nothing is saved to Firebase.',\n  },\n`;
 const lab=`  {\n    href: 'theme-lab.html',\n    icon: '◈',\n    title: 'All-in Show Theme Lab',\n    description: 'Compare Casino and Clockwork art, variants, intensity, copy, motion and sound without creating a table.',\n  },\n`;
 home=home.replace('\n];','\n'+bot+lab+'];').replace('Version 3','Version 3 test').replace(/<p class="home-foot">[\s\S]*?<\/p>/,'<p class="home-foot"><strong>Version 3 test</strong><span aria-hidden="true"> · </span><a href="../v3/">Open stable V3</a><span aria-hidden="true"> · </span><a href="../v2/">Open V2</a></p>');fs.writeFileSync(path.join(dest,'src/home.js'),home);
 let cash=fs.readFileSync(path.join(dest,'cash.html'),'utf8');
 cash=replaceOne(cash,'<strong>Version 3</strong><span aria-hidden="true"> · </span><a id="v2CashLink" href="../v2/cash.html">Open V2</a>','<strong>Version 3 test</strong><span aria-hidden="true"> · </span><a id="v2CashLink" href="../v3/cash.html">Open stable V3</a>','cash footer');
 cash=replaceOne(cash,"document.getElementById('v2CashLink').href = '../v2/cash.html' + (DEALT_PAGE ? '?mode=dealt' : '');","document.getElementById('v2CashLink').href = '../v3/cash.html' + (DEALT_PAGE ? '?mode=dealt' : '');",'cash stable link');
 const botVote=`  if (h.phase === 'runTwiceVote' && h.runTwice && h.runTwice.eligible.includes(me) && !Object.prototype.hasOwnProperty.call(h.runTwice.votes, me)) {\n    if (!bot.turn || bot.turn !== 'rt:' + h.no) { bot.turn = 'rt:' + h.no; think(500, 1400); return; }\n    send('runTwiceVote', { seat: me, kind: 'yes' }); think(300, 600); return;\n  }\n`;
 cash=replaceOne(cash,"  if (h.phase === 'betting' && h.toAct === me) {",botVote+"  if (h.phase === 'betting' && h.toAct === me) {",'bot vote');fs.writeFileSync(path.join(dest,'cash.html'),cash);
 let point=fs.readFileSync(path.join(dest,'point.html'),'utf8');point=replaceOne(point,'<strong>Version 3</strong><span aria-hidden="true"> · </span><a href="../v2/point.html">Open V2 point tracker</a>','<strong>Version 3 test</strong><span aria-hidden="true"> · </span><a href="../v3/point.html">Open stable V3 point tracker</a>','point footer');fs.writeFileSync(path.join(dest,'point.html'),point);
 fs.mkdirSync(path.join(dest,'firebase'),{recursive:true});for(const name of ['database.rules.v3.json','database.rules.merged.json'])fs.copyFileSync(path.join(root,'firebase',name),path.join(dest,'firebase',name));fs.copyFileSync(path.join(root,'firebase.v3.json'),path.join(dest,'firebase.v3.json'));
}
function digest(dir){const result={};for(const file of walk(dir)){const rel=path.relative(dir,file);result[rel]=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');}return result;}
if(check){const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'poker-v3-test-'));try{build(tmp);if(JSON.stringify(digest(tmp))!==JSON.stringify(digest(target))){console.error('v3-test is stale; run node tools/build-v3-test.js');process.exit(1);}console.log('V3 test deployment matches integrated source');}finally{fs.rmSync(tmp,{recursive:true,force:true});}}
else{build(target);console.log('Built isolated v3-test deployment');}

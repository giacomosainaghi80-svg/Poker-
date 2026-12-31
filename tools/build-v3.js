#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),pagePath=path.join(root,'v3','cash.html'),core=path.join(root,'v3','src','core');
const sections=[
 ['odds.js','// ---- engine.js'],['engine.js','// ---- dealer.js'],['dealer.js','// ---- stats.js'],['stats.js','// ---- sync.js'],['sync.js','// ---- backend-firebase.js'],['fake-server.js','</script>\n<script src="src/theme-story.js"></script>\n<script>'],
];
function build(input){
 let page=input;
 for(const [name,endMarker] of sections){
  const marker='// ---- '+name, start=page.indexOf(marker); if(start<0)throw new Error(marker+' missing');
  const end=page.indexOf(endMarker,start+marker.length); if(end<0)throw new Error('end marker for '+name+' missing');
  const source=fs.readFileSync(path.join(core,name),'utf8').trimEnd();
  page=page.slice(0,start)+marker+'\n'+source+'\n\n'+page.slice(end);
 }
 return page;
}
const current=fs.readFileSync(pagePath,'utf8'),built=build(current),check=process.argv.includes('--check');
if(check){if(current!==built){console.error('v3/cash.html embedded modules are stale; run node tools/build-v3.js');process.exit(1);}console.log('V3 embedded modules match core sources');}
else{fs.writeFileSync(pagePath,built);console.log('Built v3/cash.html from tested core modules');}

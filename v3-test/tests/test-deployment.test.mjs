import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { test } from 'node:test';

const ROOT=new URL('../../v3-test/',import.meta.url);
const text=path=>readFile(new URL(path,ROOT),'utf8');

test('V3 test deployment has complete functional shell',async()=>{
 for(const file of ['index.html','cash.html','point.html','manifest.webmanifest','sw.js','cash-v3.css','src/home.js','src/register-sw.js']) assert.ok((await stat(new URL(file,ROOT))).isFile(),file);
});

test('V3 test deployment isolates browser storage and PWA cache from stable V3',async()=>{
 const cash=await text('cash.html'), point=await text('point.html'), sw=await text('sw.js');
 assert.match(cash,/pokerV3TestTestCash/); assert.match(cash,/pokerV3TestTestLastTable/);
 assert.match(point,/pokerScoreV3TestP/); assert.match(point,/pokerShareV3TestP/);
 assert.doesNotMatch(cash,/['"]pokerV3TestCash/);
 assert.match(sw,/poker-score-v3-test-shell-2/); assert.match(sw,/\/v3-test\//);
 assert.doesNotMatch(sw,/poker-score-v3-shell-/);
});

test('test home exposes bots and stable V3 navigation',async()=>{
 const home=await text('src/home.js');
 assert.match(home,/cash\.html\?mode=dealt&test=1/);
 assert.match(home,/Test with three bots/);
 assert.match(home,/\.\.\/v3\//);
});

test('test bots support player-initiated Run it twice and test build includes straddles',async()=>{
 const cash=await text('cash.html');
 assert.match(cash,/send\('runTwiceVote', \{ seat: me, kind: 'yes' \}\)/);
 assert.match(cash,/const VERSION = 13/);
 assert.match(cash,/function straddleNextControls/);
});

test('test deployment includes merged straddle Firebase rules',async()=>{
 const merged=JSON.parse(await text('firebase/database.rules.merged.json'));
 assert.match(merged.rules.v3.tables.$gid.events.$eventId['.write'],/straddleNext/);
 assert.match(merged.rules.v3.tables.$gid.events.$eventId['.validate'],/straddleNext/);
});

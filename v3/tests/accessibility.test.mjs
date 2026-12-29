import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
const ROOT=new URL('../',import.meta.url),text=p=>readFile(new URL(p,ROOT),'utf8');

test('interactive controls keep phone-sized targets and visible keyboard focus',async()=>{
 const css=await text('cash-v3.css');
 assert.match(css,/button \{ min-height: 44px/);
 assert.match(css,/button:focus-visible[\s\S]*outline:3px solid/);
 assert.match(css,/\.actgrid button[\s\S]*min-height: 52px/);
});

test('cards and sync changes expose semantic labels and status announcements',async()=>{
 const cash=await text('cash.html');
 assert.match(cash,/role: 'img'/);assert.match(cash,/Face-down card/);assert.match(cash,/Community cards/);assert.match(cash,/role: 'status'/);
});

test('motion-heavy presentations respect reduced-motion preferences',async()=>{
 const cashCss=await text('cash-v3.css'),showCss=await text('all-in-show.css'),prototypeCss=await text('styles.css');
 assert.match(cashCss,/@media \(prefers-reduced-motion: reduce\)/);assert.match(showCss,/@media \(prefers-reduced-motion:reduce\)/);assert.match(prototypeCss,/@media \(prefers-reduced-motion: reduce\)/);
});

test('critical poker decisions use text labels rather than color alone',async()=>{
 const cash=await text('cash.html');
 for(const label of ['Fold','Check','Call ','Bet','Raise','Run once','Run it twice','Session paused']) assert.match(cash,new RegExp(label));
});

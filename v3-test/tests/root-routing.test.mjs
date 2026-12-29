import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const ROOT = new URL('../../', import.meta.url);
const text = path => readFile(new URL(path, ROOT), 'utf8');

test('site root opens stable V3 and keeps every version route available', async () => {
  const page = await text('index.html');
  assert.match(page, /http-equiv="refresh" content="0; url=\.\/v3\/"/);
  assert.match(page, /const target = legacyV1Share \? '\.\/v1\/' : '\.\/v3\/'/);
  assert.match(page, /href="\.\/v3\/"/);
  assert.match(page, /href="\.\/v3-test\/"/);
  assert.match(page, /href="\.\/v2\/"/);
  assert.match(page, /href="\.\/v1\/"/);
});

test('legacy V1 snapshot and live hashes remain routed to the preserved V1 app', async () => {
  const root = await text('index.html');
  const v1 = await text('v1/index.html');
  assert.match(root, /\^#\(\?:s\|v\)=/);
  assert.match(root, /location\.replace\(target \+ location\.search \+ location\.hash\)/);
  assert.match(v1, /pokerScoreV1/);
  assert.match(v1, /#s=/);
  assert.match(v1, /#v=/);
});

test('stable V3 home keeps the V2 link while exposing isolated test mode', async () => {
  const home = await text('v3/src/home.js');
  assert.match(home, /href="\.\.\/v2\/">Open stable V2/);
  assert.match(home, /href="\.\.\/v3-test\/">Open test version/);
});

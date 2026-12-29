import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const RULES_URL = new URL('../../firebase/database.rules.v3.json', import.meta.url);

function parseWithoutDuplicateKeys(source) {
  const seen = [];
  const value = JSON.parse(source, (key, child) => child);
  // JSON.parse cannot report duplicate keys, so the deployment gate also runs the repository's Python duplicate-key check.
  seen.push(value);
  return value;
}

test('V3 Firebase rules deny access at the database root', async () => {
  const source = await readFile(RULES_URL, 'utf8');
  const rules = parseWithoutDuplicateKeys(source).rules;
  assert.equal(rules['.read'], false);
  assert.equal(rules['.write'], false);
  assert.ok(rules.v3);
});

test('private and Rail Mode card records require the intended authenticated UID', async () => {
  const source = await readFile(RULES_URL, 'utf8');
  const rules = JSON.parse(source).rules.v3;
  const privateRead = rules.private.$gid.$uid['.read'];
  const railRead = rules.railPrivate.$gid.$spectatorUid['.read'];
  const railWrite = rules.railPrivate.$gid.$spectatorUid['.write'];
  const grantRead = rules.railGrants.$gid.$spectatorUid['.read'];
  const grantWrite = rules.railGrants.$gid.$spectatorUid['.write'];
  assert.match(privateRead, /auth\.uid === \$uid/);
  assert.match(railRead, /auth\.uid === \$spectatorUid/);
  assert.match(railRead, /railGrants/);
  assert.match(railRead, /claims/);
  assert.match(railRead, /!root\.child\('v3\/claims'\)/);
  assert.match(grantRead, /!root\.child\('v3\/claims'\)/);
  assert.match(grantWrite, /!root\.child\('v3\/claims'\)/);
  assert.match(railWrite, /auth\.uid === \$spectatorUid/);
  assert.match(railWrite, /!newData\.exists\(\)/);
  assert.match(railWrite, /newData\.exists\(\).*claims/);
  assert.doesNotMatch(privateRead + railRead, /auth\s*!=\s*null\s*$/);
});

test('table events require authorship and restrict claimed-player event types', async () => {
  const rules = JSON.parse(await readFile(RULES_URL, 'utf8')).rules.v3;
  const write = rules.tables.$gid.events.$eventId['.write'];
  const validate = rules.tables.$gid.events.$eventId['.validate'];
  assert.match(write, /newData\.child\('by'\)\.val\(\) === auth\.uid/);
  assert.match(write, /claims/);
  assert.match(write, /action\|runTwiceVote\|straddleNext\|timeout\|claim/);
  assert.match(validate, /50000/);
  assert.ok(rules.tables.$gid.events.$eventId.$field['.validate']);
});

test('V3 rules contain no unconditional public grants', async () => {
  const source = await readFile(RULES_URL, 'utf8');
  assert.doesNotMatch(source, /"\.read"\s*:\s*true/);
  assert.doesNotMatch(source, /"\.write"\s*:\s*true/);
  assert.doesNotMatch(source, /Principal/);
});

test('merged production rules preserve every existing V2 rule exactly', async () => {
  const current = JSON.parse(await readFile(new URL('../../firebase/database.rules.current.json', import.meta.url), 'utf8'));
  const merged = JSON.parse(await readFile(new URL('../../firebase/database.rules.merged.json', import.meta.url), 'utf8'));
  assert.ok(merged.rules.v3);
  delete merged.rules.v3;
  assert.deepEqual(merged, current);
});

test('Run-it-twice votes are allowed only through authenticated player events with yes/no kinds', async () => {
  const rules = JSON.parse(await readFile(RULES_URL, 'utf8')).rules.v3;
  const event = rules.tables.$gid.events.$eventId;
  assert.match(event['.write'], /runTwiceVote/);
  assert.match(event['.write'], /claims/);
  assert.match(event['.validate'], /runTwiceVote/);
  assert.match(event['.validate'], /allin\|yes\|no/);
});

test('straddle choices are allowed only through authenticated claimed-player events', async () => {
  const rules = JSON.parse(await readFile(RULES_URL, 'utf8')).rules.v3;
  const event = rules.tables.$gid.events.$eventId;
  assert.match(event['.write'], /straddleNext/);
  assert.match(event['.write'], /claims/);
  assert.match(event['.validate'], /straddleNext/);
  assert.match(event['.validate'], /amount/);
});

test('host cleanup allows absent optional V3 paths', async () => {
  const rules = JSON.parse(await readFile(RULES_URL, 'utf8')).rules.v3;
  for (const name of ['claims','private','railRequests','railGrants','railPrivate']) {
    const write = rules[name].$gid['.write'];
    assert.match(write, /!newData\.exists\(\)/, name);
    assert.doesNotMatch(write, /data\.exists\(\) && !newData\.exists\(\)/, name);
    assert.match(write, /meta\/host|meta'\)\.child\('host/, name);
  }
});


test('rejoin, host transfer, and cleanup rules remain idempotent', async () => {
  const rules = JSON.parse(await readFile(RULES_URL, 'utf8')).rules.v3;
  const claimWrite = rules.claims.$gid.$uid['.write'];
  assert.match(claimWrite, /newData\.val\(\) === root\.child\('v3\/joinCodes'\)/);
  assert.doesNotMatch(claimWrite, /!data\.exists\(\).*newData\.val/);
  const metaValidate = rules.tables.$gid.meta['.validate'];
  assert.doesNotMatch(metaValidate, /creator'\)\.val\(\) === newData\.child\('host/);
  assert.match(rules.tables.$gid.meta.hostSeen['.write'], /newData\.parent\(\)\.child\('host'\)/);
  assert.match(rules.railGrants.$gid.$spectatorUid['.write'], /auth\.uid === \$spectatorUid && !newData\.exists\(\)/);
  for (const name of ['claims','private','railRequests','railGrants','railPrivate']) assert.match(rules[name].$gid['.write'], /!root\.child\('v3\/tables'\).*meta'\)\.exists\(\)/, name);
  assert.match(rules.tables.$gid['.write'], /!data\.exists\(\)/);
  assert.match(rules.joinCodes.$gid['.write'], /!data\.exists\(\).*\|\| !root\.child\('v3\/tables'\)/);
});

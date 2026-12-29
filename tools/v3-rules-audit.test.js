// v3 rules probe against the emulator. DB_URL=http://127.0.0.1:9000 NS=demo-poker-default-rtdb node v3-rules.test.js
const assert = require('assert');
const DB = process.env.DB_URL.replace(/\/$/, ''), NS = process.env.NS || '';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function newUser(name) {
  const uid = name + '-' + Math.random().toString(36).slice(2, 8), now = Math.floor(Date.now() / 1000);
  return { name, uid, token: b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ uid, user_id: uid, sub: uid, iat: now, exp: now + 3600, firebase: { sign_in_provider: 'anonymous' } }) + '.' };
}
async function call(method, path, user, body) {
  const q = []; if (user) q.push('auth=' + encodeURIComponent(user.token)); if (NS) q.push('ns=' + NS);
  const r = await fetch(DB + '/' + path + '.json?' + q.join('&'), { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch (e) { json = text; }
  return { status: r.status, body: json, text };
}
const SV = { '.sv': 'timestamp' };
let passed = 0, failed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ok   ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const ok = (r, m) => assert.strictEqual(r.status, 200, (m || 'expected ok') + ' got ' + r.status + ' ' + r.text.slice(0, 100));
const denied = (r, m) => assert.ok(r.status === 401 || r.status === 403, (m || 'expected denied') + ' got ' + r.status + ' ' + r.text.slice(0, 100));
const rid = (n, a) => Array.from({ length: n }, () => a[Math.floor(Math.random() * a.length)]).join('');
const GID = () => rid(20, 'abcdefghijklmnopqrstuvwxyz0123456789'), CODEG = () => rid(6, 'ABCDEFGHJKMNPQRSTUVWXYZ');

(async () => {
  const [H, M, M2, S, O] = ['host', 'm', 'm2', 'spect', 'out'].map(newUser);
  const G = GID(), CODE = CODEG(), T = 'v3/tables/' + G;
  const meta = u => ({ host: u.uid, creator: u.uid, createdAt: SV, hostSeen: SV, v: 3, code: CODE });
  let k = 0; const ev = (u, o) => call('PUT', T + '/events/e' + (k++), u, Object.assign({ by: u.uid, t: SV }, o));

  await test('signed-out reads denied; signed-in read of a free code is null', async () => {
    denied(await call('GET', 'v3/rooms/' + CODE, null));
    const r = await call('GET', 'v3/rooms/' + CODE, O); ok(r); assert.strictEqual(r.body, null);
    denied(await call('GET', 'v3/tables', H)); denied(await call('GET', 'v3', H)); denied(await call('GET', 'v3/rooms', H));
  });
  await test('create: only as yourself, v must be 3, 6-letter code', async () => {
    denied(await call('PUT', T + '/meta', O, meta(H)), 'outsider as host');
    denied(await call('PUT', T + '/meta', H, Object.assign(meta(H), { v: 2 })), 'v 2');
    ok(await call('PUT', T + '/meta', H, meta(H)));
    denied(await call('PUT', T + '/meta/creator', H, O.uid), 'change creator');
    denied(await call('PUT', 'v3/joinCodes/' + G, O, CODE)); ok(await call('PUT', 'v3/joinCodes/' + G, H, CODE));
    denied(await call('GET', 'v3/joinCodes/' + G, H));
    denied(await call('PUT', 'v3/rooms/' + CODE, O, { gid: G })); ok(await call('PUT', 'v3/rooms/' + CODE, H, { gid: G }));
    const r = await call('GET', 'v3/rooms/' + CODE, O); ok(r); assert.strictEqual(r.body.gid, G);
  });
  await test('join with the right code only, for yourself', async () => {
    denied(await call('PUT', 'v3/claims/' + G + '/' + M.uid, M, 'ZZZZZZ' === CODE ? 'YYYYYY' : 'ZZZZZZ'));
    denied(await call('PUT', 'v3/claims/' + G + '/' + M.uid, O, CODE));
    for (const u of [M, M2]) ok(await call('PUT', 'v3/claims/' + G + '/' + u.uid, u, CODE));
    denied(await call('GET', 'v3/claims/' + G + '/' + M.uid, M2));
  });
  await test('events: players act and vote; outsiders and host-only types refused', async () => {
    ok(await ev(H, { type: 'startHand' }), 'host startHand');
    ok(await ev(M, { type: 'action', seat: 1, kind: 'call' }));
    denied(await ev(M, { type: 'startHand' }), 'player startHand');
    denied(await ev(O, { type: 'action', seat: 1, kind: 'call' }), 'outsider action');
    denied(await ev(M, { type: 'action', seat: 1, kind: 'call', by: H.uid }), 'forged author');
    ok(await ev(M, { type: 'runTwiceVote', seat: 1, kind: 'yes' }), 'vote yes');
    ok(await ev(M2, { type: 'runTwiceVote', seat: 2, kind: 'no' }), 'vote no');
    denied(await ev(M, { type: 'runTwiceVote', seat: 1, kind: 'maybe' }), 'bad kind');
    denied(await ev(O, { type: 'runTwiceVote', seat: 1, kind: 'yes' }), 'outsider vote');
    denied(await call('PUT', T + '/events/e0', H, null), 'delete event');
    const r = await call('GET', T + '/events', S); ok(r, 'signed-in watcher reads log');
  });
  await test('private cards: host writes, only the owner reads', async () => {
    ok(await call('PUT', 'v3/private/' + G + '/' + M.uid, H, 'cards'));
    denied(await call('PUT', 'v3/private/' + G + '/' + M.uid, M2, 'x'));
    ok(await call('GET', 'v3/private/' + G + '/' + M.uid, M));
    denied(await call('GET', 'v3/private/' + G + '/' + M.uid, M2)); denied(await call('GET', 'v3/private/' + G + '/' + M.uid, H));
  });
  await test('Rail Mode: request, consent, read, no forged grants, revoke', async () => {
    ok(await call('PUT', 'v3/railRequests/' + G + '/' + S.uid, S, M.uid), 'spectator asks M');
    denied(await call('PUT', 'v3/railGrants/' + G + '/' + S.uid, M2, M2.uid), 'M2 grants a request meant for M');
    denied(await call('PUT', 'v3/railGrants/' + G + '/' + S.uid, S, M.uid), 'spectator grants itself');
    ok(await call('PUT', 'v3/railGrants/' + G + '/' + S.uid, M, M.uid), 'M grants');
    ok(await call('PUT', 'v3/railPrivate/' + G + '/' + S.uid, M, 'Mcards'));
    denied(await call('PUT', 'v3/railPrivate/' + G + '/' + S.uid, M2, 'fake'), 'M2 writes rail cards');
    ok(await call('GET', 'v3/railPrivate/' + G + '/' + S.uid, S));
    denied(await call('GET', 'v3/railPrivate/' + G + '/' + S.uid, M2)); denied(await call('GET', 'v3/railPrivate/' + G + '/' + S.uid, H));
    // revoke as the page does (revokeRail: grant + rail cards in one write)
    ok(await call('PATCH', '', M, { ['v3/railGrants/' + G + '/' + S.uid]: null, ['v3/railPrivate/' + G + '/' + S.uid]: null }), 'revoke');
    denied(await call('GET', 'v3/railPrivate/' + G + '/' + S.uid, S), 'read after revoke');
  });
  await test('spectator stops Rail itself (request + grant + private in one write)', async () => {
    ok(await call('PUT', 'v3/railRequests/' + G + '/' + S.uid, S, M.uid));
    ok(await call('PUT', 'v3/railGrants/' + G + '/' + S.uid, M, M.uid));
    ok(await call('PUT', 'v3/railPrivate/' + G + '/' + S.uid, M, 'Mcards'));
    ok(await call('PATCH', '', S, { ['v3/railRequests/' + G + '/' + S.uid]: null, ['v3/railGrants/' + G + '/' + S.uid]: null, ['v3/railPrivate/' + G + '/' + S.uid]: null }), 'stopRail');
    denied(await call('GET', 'v3/railPrivate/' + G + '/' + S.uid, S), 'cards unreadable after stop');
  });
  await test('page flow: a phone that already joined joins again after a reload (same claim)', async () => {
    ok(await call('PUT', 'v3/claims/' + G + '/' + M.uid, M, CODE), 'rejoin with the same code');
  });
  await test('page flow: a seated player with no Rail data runs stopRail (request + grant + rail cards)', async () => {
    ok(await call('PATCH', '', M2, { ['v3/railRequests/' + G + '/' + M2.uid]: null, ['v3/railGrants/' + G + '/' + M2.uid]: null, ['v3/railPrivate/' + G + '/' + M2.uid]: null }), 'stopRail with nothing to remove');
  });
  await test('page flow: a spectator with access takes a seat; access ends and cannot be granted again', async () => {
    const S2 = newUser('spect2');
    ok(await call('PUT', 'v3/railRequests/' + G + '/' + S2.uid, S2, M.uid));
    ok(await call('PUT', 'v3/railGrants/' + G + '/' + S2.uid, M, M.uid));
    ok(await call('PUT', 'v3/railPrivate/' + G + '/' + S2.uid, M, 'Mcards'));
    ok(await call('PUT', 'v3/claims/' + G + '/' + S2.uid, S2, CODE), 'spectator joins');
    denied(await call('PUT', 'v3/railPrivate/' + G + '/' + S2.uid, M, 'Mcards2'), 'player keeps sending cards to a seated spectator');
    ok(await call('PATCH', '', S2, { ['v3/railRequests/' + G + '/' + S2.uid]: null, ['v3/railGrants/' + G + '/' + S2.uid]: null, ['v3/railPrivate/' + G + '/' + S2.uid]: null }), 'seated spectator stopRail');
    denied(await call('PUT', 'v3/railRequests/' + G + '/' + S2.uid, S2, M.uid), 'seated player asks again');
  });
  const delAll = (gid, code) => Object.assign({ ['v3/tables/' + gid]: null, ['v3/claims/' + gid]: null, ['v3/joinCodes/' + gid]: null, ['v3/private/' + gid]: null, ['v3/railRequests/' + gid]: null, ['v3/railGrants/' + gid]: null, ['v3/railPrivate/' + gid]: null }, code ? { ['v3/rooms/' + code]: null } : {});
  await test('host deletes a table with rail data (deleteTable paths)', async () => {
    denied(await call('PATCH', '', M, delAll(G, CODE)), 'player deletes');
    ok(await call('PATCH', '', H, delAll(G, CODE)), 'host deletes');
    const r = await call('GET', 'v3/railPrivate/' + G + '/' + S.uid, S); denied(r);  // no grant any more
    assert.strictEqual((await call('GET', 'v3/rooms/' + CODE, O)).body, null);
  });
  await test('host deletes a plain cash table (no private cards, no rail data ever written)', async () => {
    const G2 = GID(), C2 = CODEG(), T2 = 'v3/tables/' + G2;
    ok(await call('PUT', T2 + '/meta', H, Object.assign(meta(H), { code: C2 })));
    ok(await call('PUT', 'v3/joinCodes/' + G2, H, C2)); ok(await call('PUT', 'v3/rooms/' + C2, H, { gid: G2 }));
    ok(await call('PUT', 'v3/claims/' + G2 + '/' + M.uid, M, C2));
    ok(await call('PATCH', '', H, delAll(G2, C2)), 'deleteTable on a table without private/rail nodes');
  });
  await test('host handover updates host, heartbeat and setHost event atomically', async () => {
    const G3 = GID(), C3 = CODEG(), T3 = 'v3/tables/' + G3;
    ok(await call('PUT', T3 + '/meta', H, Object.assign(meta(H), { code: C3 })));
    ok(await call('PUT', 'v3/joinCodes/' + G3, H, C3)); ok(await call('PUT', 'v3/rooms/' + C3, H, { gid: G3 }));
    ok(await call('PUT', 'v3/claims/' + G3 + '/' + M.uid, M, C3));
    ok(await call('PATCH', '', H, {
      [T3 + '/meta/host']: M.uid,
      [T3 + '/meta/hostSeen']: SV,
      [T3 + '/events/hosthandover0001']: { by:H.uid, t:SV, type:'setHost', uid:M.uid },
    }), 'old host hands over');
    ok(await call('PUT', T3 + '/meta/hostSeen', M, SV), 'new host heartbeat');
    ok(await call('PATCH', '', M, delAll(G3, C3)), 'new host cleanup');
  });
  await test('partial and repeated table cleanup are idempotent', async () => {
    const G4 = GID(), C4 = CODEG(), T4 = 'v3/tables/' + G4;
    ok(await call('PUT', T4 + '/meta', H, Object.assign(meta(H), { code: C4 })));
    ok(await call('PUT', 'v3/joinCodes/' + G4, H, C4)); ok(await call('PUT', 'v3/rooms/' + C4, H, { gid: G4 }));
    ok(await call('PUT', 'v3/claims/' + G4 + '/' + M.uid, M, C4));
    ok(await call('DELETE', T4, H), 'table removed first');
    ok(await call('PATCH', '', H, delAll(G4, C4)), 'remaining paths removed after table');
    ok(await call('PATCH', '', H, delAll(G4, C4)), 'repeated cleanup');
  });
  await test('point tracker live share: owner only', async () => {
    const P = 'v3/pointGames/' + GID();
    ok(await call('PUT', P, H, { owner: H.uid, json: '{}', updatedAt: 1 }));
    denied(await call('PUT', P, O, { owner: O.uid, json: '{}', updatedAt: 2 }));
    ok(await call('GET', P, O)); denied(await call('GET', P, null));
    ok(await call('PUT', P, H, null));
  });
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();

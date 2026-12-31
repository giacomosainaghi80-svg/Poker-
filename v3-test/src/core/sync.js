/*
 * Sync layer for the multi-phone cash game. Pure logic (no DOM, no Firebase import): it talks to a "backend" object, so it can run
 * against Firebase (v2/src/backend-firebase.js) or an in-memory fake (v2/tests/fake-backend.js).
 *
 * Backend contract (all methods may be async where noted):
 *   uid()                         -> this phone's user id (string) or null (watch only)
 *   now()                         -> server time estimate in ms
 *   createTable(gid, meta, code)  -> Promise     (host: writes tables/<gid>/meta, joinCodes/<gid> and rooms/<code>; rejects 'code taken')
 *   readRoom(code)                -> Promise<gid|null>   (rooms/<code>: which table a code opens)
 *   join(gid, code)               -> Promise     (writes claims/<gid>/<uid> = code: proof of knowing the table code)
 *   setHost(gid, uid, wire)       -> { key, promise }   (one atomic write: meta.host, meta.hostSeen and the setHost event)
 *   heartbeat(gid)                -> Promise     (host: meta.hostSeen = server time, so players can tell the host is still there)
 *   subscribe(gid, handlers)      -> unsubscribe  handlers: onMeta(meta|null), onEvent(key, wire), onRemoved(key), onError(err)
 *   push(gid, wireEvent)          -> { key, promise }   (adds the server timestamp `t` itself; local echo appears at once)
 *   setCoHost(gid, uid)           -> Promise     (mirrors the co-host into meta so the database rules can see it)
 *   deleteTable(gid, code)        -> Promise     (host, or anyone once the table is idle 12 h: removes the table, claims, join code, room and private cards)
 *   setPrivate(gid, uid, str)     -> Promise     (dealt cards: host/co-host writes private/<gid>/<uid>, readable only by that user)
 *   subscribePrivate(gid, uid, f) -> unsubscribe  (f(str|null) whenever this user's private record changes)
 *
 * The game state is never stored: every phone replays the event log (ordered by server timestamp, then push key) with PokerEngine and gets the same table.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine'));
  else root.PokerSync = factory(root.PokerEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  const GID_RE = /^[a-z0-9]{20}$/;
  // Table codes: 6 capitals without I, L and O (easy to read out loud), over 190 million codes.
  const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;
  const HOST_AWAY_MS = 5 * 60 * 1000;      // players may take over hosting after this (the rules check the same number)
  const HEARTBEAT_MS = 60 * 1000;
  const WIRE_FIELDS = ['by', 't', 'type', 'seat', 'kind', 'amount', 'delta', 'sb', 'name', 'uid'];

  function randomId(n, alphabet) {
    const c = (typeof globalThis !== 'undefined' && globalThis.crypto) || (typeof self !== 'undefined' && self.crypto);
    if (!c || !c.getRandomValues) throw new Error('no secure random generator available');
    const a = new Uint32Array(n);
    c.getRandomValues(a);
    return Array.from(a, x => alphabet[x % alphabet.length]).join('');
  }
  const newGid = () => randomId(20, 'abcdefghijklmnopqrstuvwxyz0123456789');
  const newCode = () => randomId(6, CODE_ALPHABET);
  // What a person typed as a code: capitals, no spaces; returns null if it cannot be a code.
  const cleanCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z]/g, ''); return CODE_RE.test(c) ? c : null; };

  // #t=<CODE> opens a table to join (the app looks the code up); #watch=<gid> only watches.
  function parseLink(hash) {
    let m = /^#t=([A-Za-z]{6})$/.exec(hash || '');
    if (m && cleanCode(m[1])) return { mode: 'join', gid: null, code: cleanCode(m[1]) };
    m = /^#watch=([a-z0-9]{20})$/.exec(hash || '');
    if (m) return { mode: 'watch', gid: m[1], code: null };
    return null;
  }
  const joinLink = (base, code) => base.split('#')[0] + '#t=' + code;
  const watchLink = (base, gid) => base.split('#')[0] + '#watch=' + gid;

  // ---- wire format: only the fields the database rules allow; complex payloads travel as a JSON string in `json`
  function toWire(ev) {
    const w = {};
    for (const k of WIRE_FIELDS) if (ev[k] !== undefined) w[k] = ev[k];
    if (ev.type === 'pickWinners') w.json = JSON.stringify({ picks: ev.picks || [] });
    else if (ev.type === 'init') w.json = JSON.stringify(ev.config);
    else if (ev.json !== undefined) w.json = ev.json;
    return w;
  }
  function fromWire(w, meta) {
    const ev = {};
    for (const k of WIRE_FIELDS) if (w[k] !== undefined) ev[k] = w[k];
    if (typeof w.json === 'string') {
      if (w.type === 'pickWinners') { try { ev.picks = JSON.parse(w.json).picks; } catch (e) { ev.picks = null; } }
      else if (w.type === 'init') { try { ev.config = Object.assign({}, JSON.parse(w.json), { multi: true, host: meta && (meta.creator || meta.host) }); } catch (e) { ev.config = null; } }
      else ev.json = w.json;
    }
    return ev;
  }

  // ---- creating and joining
  async function createTable(backend, config) {
    const uid = backend.uid();
    if (!uid) throw new Error('not signed in');
    const cfg = Object.assign({}, config, { multi: true, host: uid });
    E.createGame(cfg);                                           // validates the settings (throws if they are bad)
    // A code still used by an open table is refused by the database; try a few others (it almost never happens).
    for (let attempt = 0; ; attempt++) {
      const gid = newGid(), code = newCode();
      try {
        await backend.createTable(gid, { host: uid, creator: uid, createdAt: backend.now(), v: 3, code }, code);
      } catch (e) {
        if (attempt < 4 && /code taken|permission/i.test(String(e && e.message))) continue;
        throw e;
      }
      const { promise } = backend.push(gid, toWire({ by: uid, type: 'init', config: cfg }));
      await promise;
      return { gid, code };
    }
  }
  // Looks a code up: the table id, or null when no open table has this code.
  async function findTable(backend, code) {
    const c = cleanCode(code);
    if (!c) return null;
    const gid = await backend.readRoom(c);
    return typeof gid === 'string' && GID_RE.test(gid) ? gid : null;
  }
  async function joinTable(backend, gid, code) {
    if (!GID_RE.test(gid) || !CODE_RE.test(code)) throw new Error('that table code is not valid');
    await backend.join(gid, code);
  }

  // ---- a connection to one table
  function connect(backend, gid) {
    const events = new Map();          // push key -> wire event
    const listeners = new Set();
    let meta = null, status = 'connecting', error = null, cache = null;
    let fullReplays = 0, incrementalApplies = 0;
    let wasLive = false, resolveReady, priv = null, unsubPriv = null;
    const ready = new Promise(r => { resolveReady = r; });

    // ready() resolves once the game itself has loaded (not just the table info), or the table is missing, or an error happened.
    // checked once per batch of arriving events (at load the database sends the whole night one event at a time:
    // replaying the game after each one froze older phones), and never again once ready
    let isReady = false, readyQueued = false;
    const checkReady = () => {
      if (isReady || readyQueued) return;
      readyQueued = true;
      setTimeout(() => { readyQueued = false; if (isReady) return; if (status === 'notfound' || status === 'ended' || status === 'error' || compute().state) { isReady = true; resolveReady(); } }, 0);
    };
    const notify = keepCache => { if (!keepCache) cache = null; listeners.forEach(f => { try { f(); } catch (e) { /* a listener must not break syncing */ } }); checkReady(); };
    const unsubscribe = backend.subscribe(gid, {
      onMeta(m) {
        if (m === null) status = wasLive ? 'ended' : 'notfound'; else { status = 'live'; wasLive = true; }
        meta = m; notify(false);
      },
      onEvent(key, w) { const existed=events.has(key);events.set(key, w);notify(!existed&&appendEvent(key)); },
      onRemoved(key) { events.delete(key); notify(false); },
      onError(e) { status = 'error'; error = e; notify(false); },
    });
    // dealt cards: this player's two cards arrive privately (only this user can read them)
    let privRetry = null;
    const subPriv = () => {
      if (!backend.subscribePrivate || !backend.uid()) return;
      if (unsubPriv) { try { unsubPriv(); } catch (e) { /* already gone */ } }
      unsubPriv = backend.subscribePrivate(gid, backend.uid(), v => {
        if (v === undefined) { clearTimeout(privRetry); privRetry = setTimeout(subPriv, 3000); return; }   // the database dropped it: try again
        priv = typeof v === 'string' ? v : null; notify(true);
      });
    };
    subPriv();

    function compute() {
      if (cache) return cache;
      // Order = the time the server recorded each event (push keys come from each phone's own clock, which may be wrong).
      // A phone's own unconfirmed event carries an estimate until the server's time arrives, then it moves into place.
      const order=orderedLog(),initKey=order.initKey,used=order.used;
      if (!meta || !initKey) { cache = { status, error, meta, state: null, init: null, effective: [], ignored: [], keys: [], list:[] }; return cache; }
      const list=used.map(k=>fromWire(events.get(k),meta));
      fullReplays++;
      const res = E.replay(list);
      cache = {
        status, error, meta, state: res.state, init: res.init, effective: res.effective,
        ignored: res.ignored.map(x => ({ key: used[x.i], error: x.error })), keys: used, list,
      };
      return cache;
    }

    function orderedLog(){
      const tOf=k=>{const t=events.get(k).t;return Number.isFinite(t)?t:Infinity;};
      const sorted=[...events.keys()].sort((x,y)=>(tOf(x)-tOf(y))||(x<y?-1:x>y?1:0));
      const initKey=meta?sorted.find(k=>events.get(k).type==='init'&&events.get(k).by===(meta.creator||meta.host))||null:null;
      return {initKey,used:initKey?[initKey].concat(sorted.filter(k=>k!==initKey)):[]};
    }
    function appendEvent(key){
      if(!cache||!cache.state||!cache.init||!meta)return false;
      const order=orderedLog(),used=order.used;
      if(!order.initKey||used.length!==cache.keys.length+1||used[used.length-1]!==key)return false;
      for(let i=0;i<cache.keys.length;i++)if(cache.keys[i]!==used[i])return false;
      const ev=fromWire(events.get(key),meta);
      if(!ev||ev.type==='init'||ev.type==='undo')return false;
      const effective=cache.effective.slice(),ignored=cache.ignored.slice(),list=cache.list.concat([ev]);
      const applied=E.apply(cache.state,ev);
      let state=cache.state;
      if(applied.error)ignored.push({key,error:applied.error});else{state=applied.state;effective.push(ev);}
      cache={status,error,meta,state,init:cache.init,effective,ignored,keys:used,list};
      incrementalApplies++;
      return true;
    }
    function send(type, fields) {
      const snap = compute();
      const uid = backend.uid();
      if (!uid) return { error: 'You are only watching this game.' };
      if (!snap.state) return { error: 'Not connected to the game yet.' };
      if (snap.state.ended) return { error: 'The game has ended.' };
      const ev = Object.assign({ by: uid, t: backend.now(), type }, fields || {});
      // Check it locally first so a mistaken tap never reaches the database. (Undo is checked by the replay itself.)
      if (type === 'undo') { if (!E.isHostBy(snap.state, uid)) return { error: 'host only' }; }
      else {
        const r = E.apply(snap.state, ev);
        if (r.error) return { error: r.error };
      }
      const wire = toWire(ev); delete wire.t;
      const { key, promise } = backend.push(gid, wire);
      return { key, promise };
    }

    return {
      gid, ready: () => ready, snapshot: compute, send,
      replayMetrics:()=>({fullReplays,incrementalApplies}),
      uid: () => backend.uid(), status: () => status,
      isHost: () => !!meta && backend.uid() === meta.host,
      isCreator: () => !!meta && !!meta.creator && backend.uid() === meta.creator,
      code: () => (meta && meta.code) || null,
      // true when the host's phone has not checked in for 5 minutes (closed app, locked phone, lost battery)
      hostAway: () => !!meta && Number.isFinite(meta.hostSeen) && backend.now() - meta.hostSeen > HOST_AWAY_MS,
      hostSeenAgo: () => (meta && Number.isFinite(meta.hostSeen) ? backend.now() - meta.hostSeen : 0),
      heartbeat: () => (meta && backend.uid() === meta.host ? backend.heartbeat(gid) : Promise.resolve()),
      // Hand hosting to someone (host), or take it (yourself: the creator at any time, a player once the host is away).
      setHost(uid) {
        const snap = compute(), me = backend.uid();
        if (!me || !snap.state) return { error: 'Not connected to the game yet.' };
        const ev = { by: me, t: backend.now(), type: 'setHost', uid };
        const r = E.apply(snap.state, ev);
        if (r.error) return { error: r.error };
        const wire = toWire(ev); delete wire.t;
        return backend.setHost(gid, uid, wire);
      },
      mySeat: () => { const s = compute().state; if (!s) return null; const p = s.players.find(q => q.uid === backend.uid() && q.status !== 'empty'); return p ? p.seat : null; },
      onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      async setCoHost(uid) {
        const r = send('setCoHost', { uid });
        if (r.error) throw new Error(r.error);
        await r.promise;
        await backend.setCoHost(gid, uid);
      },
      async endTable() { await backend.deleteTable(gid, meta && meta.code); },
      myPrivate: () => priv,
      reloadPrivate: () => subPriv(),
      sendPrivate: (uid, str) => backend.setPrivate(gid, uid, str),
      close() { unsubscribe(); if (unsubPriv) unsubPriv(); listeners.clear(); },
    };
  }

  return { GID_RE, CODE_RE, HOST_AWAY_MS, HEARTBEAT_MS, newGid, newCode, cleanCode, parseLink, joinLink, watchLink, toWire, fromWire, createTable, findTable, joinTable, connect };
});


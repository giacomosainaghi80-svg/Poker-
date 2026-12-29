/*
 * In-memory stand-in for Firebase (used by the tests, and by the app's Testing table: you + 3 bots, nothing online), for testing the sync layer without a network. Mimics what matters:
 *  - push keys are made on the phone from its own clock (so a slow or offline phone can create "old" keys)
 *  - the pushing phone sees its own event at once (local echo) with an estimated time; the server then confirms it with the real time
 *  - events reach other phones after a delay; an offline phone receives nothing until it comes back, and its writes wait
 *  - writes that the real security rules would refuse are refused (the local echo is then rolled back)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PokerFakeServer = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
const PLAYER_TYPES = ['action', 'runTwiceVote', 'straddleNext', 'timeout', 'claim', 'sitOut', 'sitIn', 'leave', 'rebuy', 'show', 'muck', 'board', 'voidHand'];
const AWAY_MS = 5 * 60 * 1000, IDLE_MS = 12 * 60 * 60 * 1000;
const clone = o => JSON.parse(JSON.stringify(o));

class FakeServer {
  constructor() { this.tables = {}; this.codes = {}; this.claims = {}; this.rooms = {}; this.priv = {}; this.privSubs = []; this.subs = []; this.seq = 0; this.writes = 0; this.clockShift = 0; }
  now() { return Date.now() + this.clockShift; }
  sendMeta(gid) { const t = this.tables[gid]; this.subs.filter(s => s.gid === gid).forEach(s => this.deliver(s, () => s.h.onMeta(t ? clone(t.meta) : null))); }

  connect(uid, opts) {
    const server = this, o = Object.assign({ latency: 0, skew: 0 }, opts);
    const be = {
      online: true, latency: o.latency, pending: [], queue: [], name: uid,
      uid: () => uid,
      now: () => server.now() + o.skew,
      goOffline() { be.online = false; },
      goOnline() {
        be.online = true;
        const q = be.queue.splice(0), p = be.pending.splice(0);
        q.forEach(fn => fn());
        p.forEach(fn => setTimeout(fn, be.latency));
      },
      async createTable(gid, meta, code) {
        if (server.tables[gid]) throw new Error('PERMISSION_DENIED');
        if (meta.host !== uid || meta.creator !== uid || meta.code !== code) throw new Error('PERMISSION_DENIED');
        const old = server.rooms[code] && server.tables[server.rooms[code]];
        if (old && server.now() - old.meta.hostSeen < IDLE_MS) throw new Error('code taken');
        server.tables[gid] = { meta: Object.assign(clone(meta), { hostSeen: server.now() }), events: {} };
        server.codes[gid] = code;
        server.rooms[code] = gid;
      },
      async readRoom(code) { return server.rooms[code] || null; },
      setHost(gid, newHost, wire) {
        const key = '-' + (server.now() + o.skew).toString(36).padStart(9, '0') + (++server.seq).toString(36).padStart(5, '0');
        const promise = new Promise((resolve, reject) => setTimeout(() => {
          const t = server.tables[gid];
          const claimed = !!(server.claims[gid] && server.claims[gid][uid]);
          const ok = t && wire.by === uid && wire.uid === newHost && (uid === t.meta.host
            || (newHost === uid && (uid === t.meta.creator || (claimed && server.now() - t.meta.hostSeen > AWAY_MS))));
          if (!ok) return reject(new Error('PERMISSION_DENIED'));
          server.writes++;
          t.meta.host = newHost; t.meta.hostSeen = server.now();
          t.events[key] = Object.assign(clone(wire), { t: server.now() });
          server.sendMeta(gid);
          server.subs.filter(s => s.gid === gid).forEach(s => server.deliver(s, () => s.h.onEvent(key, clone(t.events[key]))));
          resolve();
        }, be.latency));
        promise.catch(() => {});
        return { key, promise };
      },
      async heartbeat(gid) {
        const t = server.tables[gid];
        if (!t || t.meta.host !== uid) throw new Error('PERMISSION_DENIED');
        t.meta.hostSeen = server.now();
        server.sendMeta(gid);
      },
      async join(gid, code) {
        if (!uid || server.codes[gid] !== code) throw new Error('PERMISSION_DENIED');
        (server.claims[gid] = server.claims[gid] || {})[uid] = true;
      },
      subscribe(gid, h) {
        const sub = { gid, h, be };
        server.subs.push(sub);
        server.deliver(sub, () => {
          const t = server.tables[gid];
          h.onMeta(t ? clone(t.meta) : null);
          if (t) Object.keys(t.events).sort().forEach(k => h.onEvent(k, clone(t.events[k])));
        });
        return () => { server.subs = server.subs.filter(s => s !== sub); };
      },
      push(gid, wire) {
        const key = '-' + (server.now() + o.skew).toString(36).padStart(9, '0') + (++server.seq).toString(36).padStart(5, '0');
        const echo = Object.assign({}, clone(wire), { t: be.now() });
        server.subs.filter(s => s.be === be && s.gid === gid).forEach(s => s.h.onEvent(key, clone(echo)));   // synchronous, like the real SDK's local events
        const promise = new Promise((resolve, reject) => {
          const write = () => setTimeout(() => {
            const t = server.tables[gid];
            const claimed = !!(server.claims[gid] && server.claims[gid][uid]);
            const host = t && (uid === t.meta.host || uid === t.meta.coHost);
            const ok = t && wire.by === uid && !t.events[key] && (host || (claimed && PLAYER_TYPES.includes(wire.type)));
            if (!ok) {
              server.subs.filter(s => s.be === be && s.gid === gid).forEach(s => s.h.onRemoved(key));   // rollback of the local echo
              return reject(new Error('PERMISSION_DENIED'));
            }
            server.writes++;
            t.events[key] = Object.assign(clone(wire), { t: server.now() });
            server.subs.filter(s => s.gid === gid).forEach(s => server.deliver(s, () => s.h.onEvent(key, clone(t.events[key]))));
            resolve();
          }, be.latency);
          if (be.online) write(); else be.queue.push(write);
        });
        promise.catch(() => {});      // the caller may ignore a refused write
        return { key, promise };
      },
      async setPrivate(gid, to, str) {
        const t = server.tables[gid];
        if (!t || (t.meta.host !== uid && t.meta.coHost !== uid) || typeof str !== 'string' || str.length > 400) throw new Error('PERMISSION_DENIED');
        (server.priv[gid] = server.priv[gid] || {})[to] = str;
        server.privSubs.filter(s => s.gid === gid && s.uid === to).forEach(s => server.deliver(s, () => s.f(str)));
      },
      subscribePrivate(gid, me, f) {
        if (me !== uid) throw new Error('PERMISSION_DENIED');             // the rules let a user read only their own record
        const sub = { gid, uid: me, f, be };
        server.privSubs.push(sub);
        server.deliver(sub, () => f((server.priv[gid] || {})[me] || null));
        return () => { server.privSubs = server.privSubs.filter(s => s !== sub); };
      },
      async setCoHost(gid, coHost) {
        const t = server.tables[gid];
        if (!t || t.meta.host !== uid) throw new Error('PERMISSION_DENIED');
        t.meta.coHost = coHost;
        server.subs.filter(s => s.gid === gid).forEach(s => server.deliver(s, () => s.h.onMeta(clone(t.meta))));
      },
      async deleteTable(gid, code) {
        const t = server.tables[gid];
        if (!t || (t.meta.host !== uid && server.now() - t.meta.hostSeen < IDLE_MS)) throw new Error('PERMISSION_DENIED');
        const keys = Object.keys(t.events);
        delete server.tables[gid]; delete server.codes[gid]; delete server.claims[gid]; delete server.priv[gid];
        if (code && server.rooms[code] === gid) delete server.rooms[code];
        server.subs.filter(s => s.gid === gid).forEach(s => server.deliver(s, () => { keys.forEach(k => s.h.onRemoved(k)); s.h.onMeta(null); }));
      },
    };
    return be;
  }

  deliver(sub, fn) {
    if (sub.be.online) setTimeout(fn, sub.be.latency);
    else sub.be.pending.push(fn);
  }
}



  return { FakeServer };
});

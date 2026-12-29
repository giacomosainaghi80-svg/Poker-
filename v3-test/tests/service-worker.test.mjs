import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

const SOURCE = new URL('../src/register-sw.js', import.meta.url);

async function loadRegistration({ controller = null, activeHand = false } = {}) {
  const source = await readFile(SOURCE, 'utf8');
  const listeners = {};
  const storage = new Map();
  const appended = [];
  let reloads = 0;

  const body = {
    classList: { contains: (name) => name === 'v3-active-hand' && activeHand },
    append: (node) => appended.push(node),
  };
  const document = {
    body,
    documentElement: { style: { setProperty() {} } },
    getElementById: (id) => appended.find((node) => node.id === id) || null,
    createTextNode: (text) => ({ text }),
    createElement: (tag) => ({
      tag,
      append() {},
      setAttribute() {},
      style: {},
    }),
  };
  const serviceWorker = {
    controller,
    addEventListener: (type, callback) => { listeners[type] = callback; },
    register: async () => ({ update: async () => {} }),
  };
  const window = {
    innerHeight: 800,
    visualViewport: null,
    addEventListener: (type, callback) => { listeners['window:' + type] = callback; },
  };
  const location = { protocol: 'https:', reload: () => { reloads += 1; } };
  const sessionStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };

  runInNewContext(source, {
    Boolean,
    Math,
    document,
    location,
    navigator: { serviceWorker },
    sessionStorage,
    setTimeout() {},
    window,
  });

  return {
    triggerTakeover: () => listeners.controllerchange(),
    appended,
    reloads: () => reloads,
    storage,
  };
}

test('first service-worker takeover never reloads a new visitor', async () => {
  const page = await loadRegistration();
  page.triggerTakeover();
  assert.equal(page.reloads(), 0);
  assert.equal(page.storage.has('pokerV3TestReloaded'), false);
  assert.equal(page.appended.length, 0);
});

test('an existing installation may refresh when an update takes control between hands', async () => {
  const page = await loadRegistration({ controller: {} });
  page.triggerTakeover();
  assert.equal(page.reloads(), 1);
  assert.equal(page.storage.get('pokerV3TestReloaded'), '1');
});

test('an existing installation shows an update prompt instead of reloading an active hand', async () => {
  const page = await loadRegistration({ controller: {}, activeHand: true });
  page.triggerTakeover();
  assert.equal(page.reloads(), 0);
  assert.equal(page.appended.at(-1)?.id, 'v3UpdateReady');
});


test('a later service-worker update is handled after first-install takeover', async () => {
  const page = await loadRegistration();
  page.triggerTakeover();
  assert.equal(page.reloads(), 0);
  page.triggerTakeover();
  assert.equal(page.reloads(), 1);
  assert.equal(page.storage.get('pokerV3TestReloaded'), '1');
});

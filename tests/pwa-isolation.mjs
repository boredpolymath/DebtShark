import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';

const origin = 'https://boredpolymath.github.io';
const scope = origin + '/DebtShark/';
const prefix = 'debtshark:' + scope + ':';
const dist = new URL('../dist/', import.meta.url);
const html = readFileSync(new URL('index.html', dist), 'utf8');
const appFiles = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)]
  .map(([, file]) => new URL(file, scope).href);
const foreignName = 'another-app:foreign-cache';
const entries = new Map([
  [foreignName, new Map([[scope + 'index.html', new Response('FOREIGN APP')]])],
  ['debtshark:' + origin + '/:v2', new Map()],
  [prefix + 'old', new Map()],
]);
const opened = [];
const writes = [];
let networkResponse;
let cacheWriteFails = false;

function urlOf(request) {
  return typeof request === 'string' ? request : request.url;
}

const cacheStorage = {
  async keys() { return [...entries.keys()]; },
  async delete(name) { return entries.delete(name); },
  async open(name) {
    opened.push(name);
    if (!entries.has(name)) entries.set(name, new Map());
    const data = entries.get(name);
    return {
      async addAll(requests) {
        for (const request of requests) {
          assert(request.url.startsWith(scope), 'Precache escaped DebtShark');
          assert.equal(request.redirect, 'error');
          const file = new URL(request.url).pathname.slice('/DebtShark/'.length) || 'index.html';
          assert(existsSync(new URL(file, dist)), 'Precache file is missing: ' + file);
          data.set(request.url, new Response('DEBTSHARK'));
        }
      },
      async put(request, response) {
        if (cacheWriteFails) throw Error('Cache is full');
        writes.push(request.url);
        data.set(request.url, response);
      },
      async match(request) { return data.get(urlOf(request))?.clone(); },
    };
  },
  match() { throw Error('Cross-cache lookup is forbidden'); },
};

const worker = readFileSync(new URL('../dist/sw.js', import.meta.url), 'utf8');

function startWorker(registrationScope, scriptUrl = scope + 'sw.js') {
  const events = new Map();
  const actions = [];
  vm.runInNewContext(worker, {
    self: {
      registration: {
        scope: registrationScope,
        unregister: async () => actions.push('unregister'),
      },
      location: new URL(scriptUrl),
      clients: { claim: async () => actions.push('claim') },
      skipWaiting: async () => actions.push('skipWaiting'),
      addEventListener: (name, callback) => events.set(name, callback),
    },
    caches: cacheStorage, URL, Request, Response,
    fetch: async () => {
      if (networkResponse) {
        return Object.defineProperty(networkResponse.clone(), 'redirected', { value: networkResponse.redirected });
      }
      throw Error('Offline');
    },
  });
  return {
    actions,
    async lifecycle(type) {
      let task;
      events.get(type)({ waitUntil: promise => task = promise });
      await task;
    },
    request(url, { method = 'GET', mode = 'navigate' } = {}) {
      let response;
      events.get('fetch')?.({
        request: { method, url, mode },
        respondWith: promise => response = promise,
      });
      return response;
    },
  };
}

for (const [wrongScope, wrongScript] of [
  [origin + '/', scope + 'sw.js'],
  [origin + '/', origin + '/sw.js'],
  [origin + '/OtherApp/', origin + '/OtherApp/sw.js'],
]) {
  const misplaced = startWorker(wrongScope, wrongScript);
  await misplaced.lifecycle('install');
  await misplaced.lifecycle('activate');
  assert.deepEqual(misplaced.actions, ['skipWaiting', 'unregister']);
  assert.equal(misplaced.request(wrongScope), undefined);
}
assert.deepEqual(opened, []);

const app = startWorker(scope);
await app.lifecycle('install');
await app.lifecycle('activate');
const [activeCache] = [...entries.keys()].filter(name => name.startsWith(prefix));
for (const url of appFiles) {
  assert(entries.get(activeCache).has(url), 'Linked app file is missing from precache: ' + url);
}
assert.deepEqual(app.actions, ['skipWaiting', 'claim']);
assert(entries.has(foreignName), 'Activation deleted another app cache');
assert(entries.has('debtshark:' + origin + '/:v2'), 'Activation deleted a different scope cache');
assert(!entries.has(prefix + 'old'), 'Activation failed to retire a DebtShark cache');
assert(opened.every(name => name.startsWith(prefix)), 'Worker opened a foreign cache');

for (const url of [
  origin + '/', origin + '/OtherApp/', origin + '/DebtShark2/',
  scope + 'other-app/index.html', scope + 'styles.css?foreign',
  'https://example.test/DebtShark/',
]) {
  assert.equal(app.request(url), undefined, 'Worker intercepted ' + url);
}
assert.equal(app.request(scope, { method: 'POST' }), undefined);
assert.equal(await (await app.request(scope + '?source=shortcut')).text(), 'DEBTSHARK');
assert.equal(await (await app.request(scope + 'app.js?v=3', { mode: 'cors' })).text(), 'DEBTSHARK');
networkResponse = Object.defineProperty(new Response('REDIRECTED'), 'redirected', { value: true });
assert.equal(await (await app.request(scope)).text(), 'REDIRECTED');
assert.deepEqual(writes, [], 'Worker cached a redirected response');
networkResponse = new Response('CURRENT');
assert.equal(await (await app.request(scope + '?source=shortcut')).text(), 'CURRENT');
assert.deepEqual(writes, [], 'Worker cached a query variant');
assert.equal(await (await app.request(scope)).text(), 'CURRENT');
assert.deepEqual(writes, [scope]);
cacheWriteFails = true;
assert.equal(await (await app.request(scope)).text(), 'CURRENT');
networkResponse = null;
for (const [name, data] of entries) if (name.startsWith(prefix)) data.clear();
assert.equal((await app.request(scope + 'index.html')).type, 'error', 'Worker read a foreign fallback');
console.log('DebtShark worker scope, offline launch, and cache isolation passed.');

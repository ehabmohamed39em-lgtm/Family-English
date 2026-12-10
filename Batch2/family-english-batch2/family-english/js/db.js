// Tiny IndexedDB layer. All learner data lives here, on this device only.
import { SCHEMA_VERSION } from './config.js';

const DB_NAME = 'family-english';
let dbPromise = null;

// One function per schema version. Never edit an old step; add a new one.
const MIGRATIONS = {
  1(db) {
    db.createObjectStore('meta', { keyPath: 'key' });
    db.createObjectStore('profiles', { keyPath: 'id' });
    // Every per-learner item (lesson progress, review cards, attempts, XP events,
    // badges…) is a "record" tagged with its profileId, so one profile can be
    // exported or deleted without touching another.
    const records = db.createObjectStore('records', { keyPath: 'key' });
    records.createIndex('byProfile', 'profileId');
    records.createIndex('byProfileType', ['profileId', 'type']);
    // Imported lesson / vocabulary packs (shared by the family, not per learner).
    const content = db.createObjectStore('content', { keyPath: 'id' });
    content.createIndex('byKind', 'kind');
  },
};

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) { reject(new Error('no-indexeddb')); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, SCHEMA_VERSION); } catch (e) { reject(e); return; }
    req.onupgradeneeded = (e) => {
      const db = req.result;
      for (let v = e.oldVersion + 1; v <= SCHEMA_VERSION; v++) {
        if (MIGRATIONS[v]) MIGRATIONS[v](db, req.transaction);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab opened a newer version: close so it can upgrade, then reload.
      db.onversionchange = () => { db.close(); dbPromise = null; location.reload(); };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error || new Error('db-open-failed')); };
    req.onblocked = () => { /* an old tab is open; it will close on versionchange */ };
  });
  return dbPromise;
}

export const req2p = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

/** Run fn inside one transaction. If fn throws or any request fails, everything rolls back. */
export async function run(storeNames, mode, fn) {
  const db = await openDB();
  const names = [].concat(storeNames);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    let result;
    let failed = false;
    const fail = (err) => {
      if (failed) return;
      failed = true;
      try { tx.abort(); } catch { /* already finished */ }
      reject(err);
    };
    tx.oncomplete = () => { if (!failed) resolve(result); };
    tx.onerror = () => fail(tx.error || new Error('tx-error'));
    tx.onabort = () => fail(tx.error || new Error('tx-aborted'));
    try {
      const stores = Object.fromEntries(names.map((n) => [n, tx.objectStore(n)]));
      Promise.resolve(fn(stores, tx)).then((v) => { result = v; }, fail);
    } catch (err) {
      fail(err);
    }
  });
}

export const get = (store, key) => run(store, 'readonly', (s) => req2p(s[store].get(key)));
export const getAll = (store) => run(store, 'readonly', (s) => req2p(s[store].getAll()));
export const put = (store, value) => run(store, 'readwrite', (s) => req2p(s[store].put(value)));

export const recordKey = (profileId, type, id) => `${profileId}|${type}|${id}`;

export const recordsFor = (profileId) =>
  run('records', 'readonly', (s) => req2p(s.records.index('byProfile').getAll(profileId)));

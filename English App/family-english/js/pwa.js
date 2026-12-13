// Install prompt, service-worker registration, safe updates, offline/storage status.
const state = {
  swSupported: 'serviceWorker' in navigator && self.isSecureContext,
  registration: null,
  updateReady: false,
  installAvailable: false,
  standalone: false,
  applying: false,
};
let deferredPrompt = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => { try { fn(state); } catch { /* ignore */ } });

export const pwa = state;
export function onPwaChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

export async function initPWA() {
  state.standalone = isStandalone();
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    state.installAvailable = true;
    emit();
  });
  addEventListener('appinstalled', () => {
    deferredPrompt = null;
    state.installAvailable = false;
    emit();
  });
  if (!state.swSupported) { emit(); return; }

  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    state.registration = reg;
    const markUpdate = () => { state.updateReady = true; emit(); };
    if (reg.waiting && navigator.serviceWorker.controller) markUpdate();
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) markUpdate();
        else emit();
      });
    });
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (state.applying && !reloading) { reloading = true; location.reload(); }
      else emit();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {});
    });
  } catch {
    state.swSupported = false;
  }
  emit();
}

export async function promptInstall() {
  if (!deferredPrompt) return 'unavailable';
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  state.installAvailable = false;
  emit();
  return outcome;
}

/** Activate the waiting version. Learner data is in IndexedDB, which updates never touch. */
export function applyUpdate() {
  const w = state.registration && state.registration.waiting;
  if (!w) return false;
  state.applying = true;
  w.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

export async function checkForUpdate() {
  if (!state.registration) return false;
  await state.registration.update();
  await new Promise((r) => setTimeout(r, 1500));
  return !!state.registration.waiting || !!state.registration.installing;
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

async function askSW(msg) {
  if (!state.swSupported) throw new Error('no-sw');
  const reg = await withTimeout(navigator.serviceWorker.ready, 4000);
  const target = navigator.serviceWorker.controller || reg.active;
  if (!target) throw new Error('no-active-sw');
  return withTimeout(new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => resolve(e.data);
    target.postMessage(msg, [ch.port2]);
  }), 3000);
}

/** Which app-shell files are stored for offline use right now. */
export async function offlineStatus() {
  const info = await askSW({ type: 'GET_INFO' });
  const cache = await caches.open(info.shellCache);
  const files = await Promise.all(info.shell.map(async (url) => ({
    url, ok: !!(await cache.match(url, { ignoreSearch: true })),
  })));
  return { version: info.version, files, ok: files.filter((f) => f.ok).length, total: files.length };
}

export async function storageInfo() {
  const out = { usage: NaN, quota: NaN, persisted: false, canPersist: false };
  if (navigator.storage) {
    if (navigator.storage.estimate) {
      try { const e = await navigator.storage.estimate(); out.usage = e.usage; out.quota = e.quota; } catch { /* ignore */ }
    }
    if (navigator.storage.persisted) {
      try { out.persisted = await navigator.storage.persisted(); } catch { /* ignore */ }
    }
    out.canPersist = typeof navigator.storage.persist === 'function';
  }
  return out;
}

export async function requestPersist() {
  try { return await navigator.storage.persist(); } catch { return false; }
}

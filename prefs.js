// Lightweight device preferences only (localStorage). Learner data lives in IndexedDB.
const KEY = {
  uiLang: 'fe.uiLang',
  activeProfile: 'fe.activeProfile',
};

function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, String(value));
  } catch { /* storage blocked: app keeps working in memory */ }
}

export const prefs = {
  get uiLang() {
    const v = read(KEY.uiLang);
    if (v === 'ar' || v === 'en') return v;
    const nav = (navigator.language || '').toLowerCase();
    return nav.startsWith('en') ? 'en' : 'ar';
  },
  set uiLang(v) { write(KEY.uiLang, v); },
  get activeProfile() { return read(KEY.activeProfile); },
  set activeProfile(v) { write(KEY.activeProfile, v); },
};

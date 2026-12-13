// Lightweight device preferences only (localStorage). Learner data lives in IndexedDB.
const KEY = {
  uiLang: 'fe.uiLang',
  activeProfile: 'fe.activeProfile',
  voiceURI: 'fe.voiceURI',
  voiceRate: 'fe.voiceRate',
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
  // Device voice settings (shared by everyone on this device).
  get voiceURI() { return read(KEY.voiceURI); },
  set voiceURI(v) { write(KEY.voiceURI, v); },
  get voiceRate() {
    const r = Number(read(KEY.voiceRate));
    return r >= 0.5 && r <= 1.5 ? r : 0.9;
  },
  set voiceRate(v) { write(KEY.voiceRate, v); },
};

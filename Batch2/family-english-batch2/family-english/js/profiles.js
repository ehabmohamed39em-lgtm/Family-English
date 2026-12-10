// Device-local learner profiles. Convenience only: NOT a secure login.
import { run, req2p, getAll, get, put } from './db.js';
import { prefs } from './prefs.js';
import { t } from './i18n.js';

export const KINDS = ['adult', 'child', 'guest'];
export const AVATARS = ['🦁', '🐯', '🐼', '🦊', '🐢', '🐬', '🦉', '🐝', '🌟', '🚀', '🌻', '⚽', '📚', '☕'];
export const AGE_RANGES = ['3-5', '6-8', '9-12'];
export const ARABIC_HELP = ['full', 'some', 'off'];
export const MODES = ['play', 'normal'];
export const DAILY_NEW = [0, 5, 10, 15, 20];
export const DEFAULT_DAILY_NEW = 10;
export const NICK_MAX = 30;

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function cleanNickname(s) {
  // Collapse whitespace, strip control characters, cap length.
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, NICK_MAX);
}

/** Children and guests never store a name. */
export function displayName(p) {
  if (!p) return '';
  if (p.kind === 'child') return `${t('kid.name')} ${p.avatar}`;
  if (p.kind === 'guest') return t('guest.name');
  return p.nickname;
}

export async function listProfiles() {
  const all = await getAll('profiles');
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export const getProfile = (id) => get('profiles', id);

export async function createProfile({ kind, nickname, avatar, ageRange, uiLang }) {
  if (!KINDS.includes(kind)) throw new Error('bad-kind');
  const now = Date.now();
  const p = {
    id: newId(),
    kind,
    nickname: kind === 'adult' ? cleanNickname(nickname) : '',
    avatar: AVATARS.includes(avatar) ? avatar : AVATARS[0],
    ageRange: kind === 'child' && AGE_RANGES.includes(ageRange) ? ageRange : null,
    uiLang: uiLang === 'en' ? 'en' : 'ar',
    arabicHelp: 'full',
    mode: 'play', // play = points, streaks, badges shown · normal = calm, hidden (still tracked)
    dailyNew: DEFAULT_DAILY_NEW, // new review words per day
    createdAt: now,
    updatedAt: now,
  };
  if (kind === 'adult' && !p.nickname) throw new Error('nickname-required');
  await put('profiles', p);
  return p;
}

export async function updateProfile(id, changes) {
  const p = await getProfile(id);
  if (!p) throw new Error('not-found');
  const next = { ...p };
  if ('nickname' in changes && p.kind === 'adult') {
    const n = cleanNickname(changes.nickname);
    if (!n) throw new Error('nickname-required');
    next.nickname = n;
  }
  if ('avatar' in changes && AVATARS.includes(changes.avatar)) next.avatar = changes.avatar;
  if ('uiLang' in changes) next.uiLang = changes.uiLang === 'en' ? 'en' : 'ar';
  if ('arabicHelp' in changes && ARABIC_HELP.includes(changes.arabicHelp)) next.arabicHelp = changes.arabicHelp;
  if ('mode' in changes && MODES.includes(changes.mode)) next.mode = changes.mode;
  if ('dailyNew' in changes && DAILY_NEW.includes(Number(changes.dailyNew))) next.dailyNew = Number(changes.dailyNew);
  if ('ageRange' in changes && p.kind === 'child') {
    next.ageRange = AGE_RANGES.includes(changes.ageRange) ? changes.ageRange : null;
  }
  next.updatedAt = Date.now();
  await put('profiles', next);
  return next;
}

/** Deletes one profile and ONLY its records, in a single transaction. */
export async function deleteProfile(id) {
  await run(['profiles', 'records'], 'readwrite', async (s) => {
    const keys = await req2p(s.records.index('byProfile').getAllKeys(id));
    for (const k of keys) s.records.delete(k);
    s.profiles.delete(id);
  });
  if (prefs.activeProfile === id) prefs.activeProfile = null;
}

export async function getActiveProfile() {
  const id = prefs.activeProfile;
  if (!id) return null;
  const p = await getProfile(id);
  if (!p) { prefs.activeProfile = null; return null; }
  return withDefaults(p);
}

/** Fill fields added in later versions so older profiles keep working. */
export function withDefaults(p) {
  return { dailyNew: DEFAULT_DAILY_NEW, ...p };
}

export function setActiveProfile(id) { prefs.activeProfile = id; }

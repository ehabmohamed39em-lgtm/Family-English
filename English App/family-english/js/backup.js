// Export / import ONE profile's progress as a private JSON file.
// Imports are treated strictly as data: validated, whitelisted, and written in one
// transaction, so a bad file changes nothing.
import { run, req2p, recordsFor, recordKey, get } from './db.js';
import { APP_VERSION, SCHEMA_VERSION, BACKUP_FORMAT, BACKUP_MAX_BYTES } from './config.js';
import {
  KINDS, AVATARS, AGE_RANGES, ARABIC_HELP, MODES, DAILY_NEW, DEFAULT_DAILY_NEW, NICK_MAX, newId, cleanNickname, getProfile,
} from './profiles.js';

export class BackupError extends Error {
  constructor(code, field) { super(code); this.code = code; this.field = field; }
}

const MAX_RECORDS = 100000;
const MAX_DEPTH = 12;
const MAX_STRING = 20000;
const ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const TYPE_RE = /^[a-z][a-z0-9-]{0,31}$/;

export async function exportProfile(profileId) {
  const profile = await getProfile(profileId);
  if (!profile) throw new BackupError('not-found');
  const records = await recordsFor(profileId);
  const payload = {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: Date.now(),
    profile,
    records: records.map(({ type, id, data, updatedAt }) => ({ type, id, data, updatedAt })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
  const date = new Date().toISOString().slice(0, 10);
  const label = profile.kind === 'adult'
    ? profile.nickname.replace(/[^A-Za-z0-9؀-ۿ_-]+/g, '-').replace(/^-+|-+$/g, '') || 'adult'
    : profile.kind;
  return { blob, filename: `family-english-backup-${label}-${date}.json` };
}

/** Parse + validate. Returns a clean object or throws BackupError. Writes nothing. */
export function parseBackup(text) {
  if (typeof text !== 'string' || !text.trim()) throw new BackupError('empty');
  if (text.length > BACKUP_MAX_BYTES) throw new BackupError('too-big');
  let raw;
  try { raw = JSON.parse(text); } catch { throw new BackupError('json'); }
  if (!isPlainObject(raw) || raw.format !== BACKUP_FORMAT) throw new BackupError('format');
  if (!Number.isInteger(raw.schemaVersion) || raw.schemaVersion < 1) throw new BackupError('field', 'schemaVersion');
  if (raw.schemaVersion > SCHEMA_VERSION) throw new BackupError('newer');

  const p = raw.profile;
  if (!isPlainObject(p)) throw new BackupError('field', 'profile');
  const need = (cond, field) => { if (!cond) throw new BackupError('field', field); };
  need(typeof p.id === 'string' && ID_RE.test(p.id), 'profile.id');
  need(KINDS.includes(p.kind), 'profile.kind');
  need(AVATARS.includes(p.avatar), 'profile.avatar');
  need(p.uiLang === 'en' || p.uiLang === 'ar', 'profile.uiLang');
  need(ARABIC_HELP.includes(p.arabicHelp), 'profile.arabicHelp');
  need(MODES.includes(p.mode), 'profile.mode');
  need(Number.isFinite(p.createdAt), 'profile.createdAt');
  let nickname = '';
  if (p.kind === 'adult') {
    need(typeof p.nickname === 'string', 'profile.nickname');
    nickname = cleanNickname(p.nickname);
    need(nickname.length > 0 && nickname.length <= NICK_MAX, 'profile.nickname');
  }
  const ageRange = p.kind === 'child' && AGE_RANGES.includes(p.ageRange) ? p.ageRange : null;

  // Whitelist: unknown profile fields are dropped. Child/guest never carry a name.
  const profile = {
    id: p.id, kind: p.kind, nickname, avatar: p.avatar, ageRange,
    uiLang: p.uiLang, arabicHelp: p.arabicHelp, mode: p.mode,
    dailyNew: DAILY_NEW.includes(p.dailyNew) ? p.dailyNew : DEFAULT_DAILY_NEW,
    createdAt: p.createdAt, updatedAt: Number.isFinite(p.updatedAt) ? p.updatedAt : Date.now(),
  };

  need(Array.isArray(raw.records), 'records');
  need(raw.records.length <= MAX_RECORDS, 'records');
  const seen = new Set();
  const records = raw.records.map((r, i) => {
    need(isPlainObject(r), `records[${i}]`);
    need(typeof r.type === 'string' && TYPE_RE.test(r.type), `records[${i}].type`);
    need(typeof r.id === 'string' && r.id.length > 0 && r.id.length <= 128, `records[${i}].id`);
    need(isSafeJson(r.data, 0), `records[${i}].data`);
    const k = `${r.type}|${r.id}`;
    need(!seen.has(k), `records[${i}] (duplicate)`);
    seen.add(k);
    return { type: r.type, id: r.id, data: r.data, updatedAt: Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now() };
  });

  return {
    profile,
    records,
    exportedAt: Number.isFinite(raw.exportedAt) ? raw.exportedAt : null,
    appVersion: typeof raw.appVersion === 'string' ? raw.appVersion.slice(0, 20) : '?',
  };
}

export async function profileExists(id) { return !!(await get('profiles', id)); }

/**
 * mode: 'replace' — overwrite the profile with the same id (its old records are removed)
 *       'copy'    — add as a new profile with a fresh id
 * Everything happens in ONE transaction: any failure rolls back completely.
 */
export async function importBackup(parsed, mode) {
  const profile = { ...parsed.profile };
  if (mode === 'copy') {
    profile.id = newId();
    profile.createdAt = Date.now();
  }
  profile.updatedAt = Date.now();
  await run(['profiles', 'records'], 'readwrite', async (s) => {
    if (mode === 'replace') {
      const oldKeys = await req2p(s.records.index('byProfile').getAllKeys(profile.id));
      for (const k of oldKeys) s.records.delete(k);
    }
    s.profiles.put(profile);
    for (const r of parsed.records) {
      s.records.put({ key: recordKey(profile.id, r.type, r.id), profileId: profile.id, ...r });
    }
  });
  return profile;
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

function isSafeJson(v, depth) {
  if (depth > MAX_DEPTH) return false;
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'string') return v.length <= MAX_STRING;
  if (Array.isArray(v)) return v.every((x) => isSafeJson(x, depth + 1));
  if (isPlainObject(v)) {
    return Object.entries(v).every(([k, x]) => k !== '__proto__' && k.length <= 64 && isSafeJson(x, depth + 1));
  }
  return false;
}

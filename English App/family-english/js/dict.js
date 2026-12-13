// Dictionary: index + shards (500 words each), search, and conversion to review cards.
// Search and conversion are pure functions (unit-tested). Content is data only.
import { normalizeAr } from './srs.js';

export const DICT_DIR = 'content/dict/';
export const DICT_CACHE = 'fe-content-dict'; // extra shards the learner chose to keep offline
export const REVIEW_POS = new Set(['noun', 'verb', 'adjective', 'adverb']);
const AR_RE = /[؀-ۿ]/;

let indexCache = null;
const shardCache = new Map();

export async function loadIndex() {
  if (indexCache) return indexCache;
  const res = await fetch(`${DICT_DIR}index.json`);
  if (!res.ok) throw new Error(`dict index ${res.status}`);
  const idx = await res.json();
  if (idx.schema !== 'family-english-dict-index' || !Array.isArray(idx.words)) throw new Error('bad dict index');
  indexCache = idx;
  pruneOldShards(idx);
  return idx;
}

/** Remove downloaded dictionary parts that a newer index no longer lists. */
async function pruneOldShards(idx) {
  try {
    if (!('caches' in self)) return;
    const keep = new Set(idx.shards.map((s) => s.file));
    const c = await caches.open(DICT_CACHE);
    for (const req of await c.keys()) {
      const name = req.url.split('/').pop();
      if (!keep.has(name)) await c.delete(req);
    }
  } catch { /* best effort */ }
}

export async function loadShard(idx, s) {
  const meta = idx.shards[s];
  if (!meta) throw new Error('no shard');
  if (shardCache.has(meta.file)) return shardCache.get(meta.file);
  const res = await fetch(DICT_DIR + meta.file);
  if (!res.ok) throw new Error(`dict shard ${res.status}`);
  const data = await res.json();
  const map = new Map((data.entries || []).filter(validEntry).map((e) => [e.id, e]));
  shardCache.set(meta.file, map);
  return map;
}

export async function getEntry(id) {
  const idx = await loadIndex();
  const w = idx.words.find((x) => x.id === id);
  if (!w) return null;
  const map = await loadShard(idx, w.s);
  return map.get(id) || null;
}

/** Every entry in every shard (used to build the review deck). */
export async function allEntries() {
  const idx = await loadIndex();
  const out = [];
  for (let s = 0; s < idx.shards.length; s++) {
    try { out.push(...(await loadShard(idx, s)).values()); } catch { /* shard not available offline */ }
  }
  return out.sort((a, b) => a.n - b.n);
}

const S = (v, max = 600) => typeof v === 'string' && v.length <= max;
export function validEntry(e) {
  return e && S(e.id, 70) && /^w-/.test(e.id) && S(e.headword, 60) && e.headword.trim() && Array.isArray(e.senses) && e.senses.length > 0
    && e.senses.every((x) => x && S(x.pos, 20) && S(x.ar) && S(x.def) && S(x.example) && S(x.exampleAr));
}

// ---------------- Search (pure) ----------------

/**
 * words: index rows { id, w, n, l, p[], a, aa, f[], fm[]? } (fm = word-family members that are not entries).
 * filters: { level: 'A1'…|'', pos: 'noun'|'verb'|'adjective'|'adverb'|'other'|'' }
 * Returns rows ranked: exact → starts with → contains → Arabic match; then by frequency.
 */
export function searchWords(words, query, filters = {}, limit = 60) {
  const q = String(query || '').trim();
  const isAr = AR_RE.test(q);
  const qn = isAr ? normalizeAr(q) : q.toLowerCase();
  const posOk = (row) => {
    if (!filters.pos) return true;
    if (filters.pos === 'other') return row.p.some((x) => !REVIEW_POS.has(x));
    return row.p.includes(filters.pos);
  };
  const scored = [];
  for (const row of words) {
    if (filters.level && row.l !== filters.level) continue;
    if (!posOk(row)) continue;
    let score;
    let via;
    if (!qn) score = 5;
    else if (isAr) {
      const a = normalizeAr(row.aa || row.a);
      score = a.split(/\s*\/\s*|\s+/).includes(qn) ? 1 : a.includes(qn) ? 3 : null;
    } else {
      const w = row.w.toLowerCase();
      const fm = row.fm || [];
      if (w === qn || (row.f || []).includes(qn)) score = 0;
      else if (fm.includes(qn)) { score = 1; via = qn; }
      else if (w.startsWith(qn)) score = 2;
      else if (w.includes(qn) || (row.f || []).some((x) => x.startsWith(qn))) score = 4;
      else if (qn.length >= 3 && (via = fm.find((x) => x.startsWith(qn)))) score = 4;
      else score = null;
    }
    if (score !== null) scored.push([score, row.n, row, via]);
  }
  scored.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const top = scored.slice(0, limit);
  const via = new Map(top.filter((x) => x[3]).map((x) => [x[2].id, x[3]]));
  return { total: scored.length, rows: top.map((x) => x[2]), via };
}

/** Clean word-family list from a dictionary entry: [{ w, p, a, id? }] (data only). */
export function familyOf(e) {
  if (!e || !Array.isArray(e.family)) return [];
  return e.family.filter((m) => m && S(m.w, 60) && m.w.trim() && S(m.p, 20) && S(m.a, 120)
    && (m.id === undefined || (S(m.id, 70) && /^w-/.test(m.id)))).slice(0, 20);
}

// ---------------- Review deck (pure) ----------------

const splitAr = (s) => s.replace(/\(.*?\)/g, '').split(/\s*\/\s*/).map((x) => x.trim()).filter(Boolean);

/** Dictionary entry → review-deck word (first noun/verb/adjective/adverb sense), or null. */
export function entryToDeckWord(e) {
  const sense = e.senses.find((x) => REVIEW_POS.has(x.pos));
  if (!sense) return null;
  const ar = splitAr(sense.ar);
  if (!ar.length) return null;
  return {
    id: e.id,
    level: sense.level || e.level,
    headword: e.headword,
    pos: sense.pos,
    sense: sense.def,
    ar: ar[0],
    arAlt: ar.slice(1),
    enAlt: [],
    example: sense.example,
    exampleAr: sense.exampleAr,
    pron: { ipa: e.ipa ? `/${e.ipa}/` : '', cueAr: '', tip: '' },
    tags: ['dict'],
  };
}

// ---------------- Offline shards ----------------

export async function shardOffline(file) {
  if (!('caches' in self)) return false;
  return !!(await caches.match(new URL(DICT_DIR + file, location.href).href, { ignoreSearch: true }));
}
export async function downloadShard(file) {
  const c = await caches.open(DICT_CACHE);
  await c.add(new URL(DICT_DIR + file, location.href).href);
}
export async function removeShard(file) {
  const c = await caches.open(DICT_CACHE);
  await c.delete(new URL(DICT_DIR + file, location.href).href);
}

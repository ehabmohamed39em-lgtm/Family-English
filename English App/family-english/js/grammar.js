// Grammar course: topic files per level (data only), validation (pure) and progress.
import { cleanExercises } from './exercises.js';
import { run, req2p, recordKey } from './db.js';
import { applyActivity } from './gamify.js';

// Phrasal-verb sets use the same topic format, kept in their own file and list.
export const PHRASAL_FILE = 'content/vocab/phrasal.json';
export const GRAMMAR_FILES = { A1: 'content/grammar/a1.json', A2: 'content/grammar/a2.json', B1: 'content/grammar/b1.json', B2: 'content/grammar/b2.json', C1: 'content/grammar/c1.json', C2: 'content/grammar/c2.json' };

const S = (v, max = 3000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const TXT = (v) => v && S(v.en) && (v.ar === undefined || S(v.ar));
const txt = (v) => ({ en: v.en, ar: S(v.ar) ? v.ar : '' });
const ID = /^g-[a-z0-9][a-z0-9-]{1,60}$/;
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** Validate one grammar topic. Returns a clean copy or null. */
export function cleanTopic(t) {
  if (!t || !ID.test(t.id || '') || !LEVELS.includes(t.level) || !TXT(t.title) || !TXT(t.summary)) return null;
  const explain = (t.explain || []).filter(TXT).map(txt);
  const exercises = cleanExercises(t.exercises);
  if (!explain.length || !exercises.length) return null;
  const tb = t.table;
  const table = tb && Array.isArray(tb.head) && Array.isArray(tb.rows)
    && tb.head.every((c) => typeof c === 'string' && c.length <= 80)
    && tb.rows.every((r) => Array.isArray(r) && r.length === tb.head.length && r.every((c) => typeof c === 'string' && c.length <= 200))
    ? { caption: TXT(tb.caption) ? txt(tb.caption) : null, head: tb.head, rows: tb.rows } : null;
  return {
    id: t.id, level: t.level, kind: t.kind === 'phrasal' ? 'phrasal' : '', title: txt(t.title), summary: txt(t.summary), explain, table,
    examples: (t.examples || []).filter(TXT).map(txt),
    mistakes: (t.mistakes || []).filter((m) => m && S(m.wrong, 200) && S(m.right, 200) && TXT(m.why))
      .map((m) => ({ wrong: m.wrong, right: m.right, why: txt(m.why) })),
    tips: (t.tips || []).filter(TXT).map(txt),
    exercises,
  };
}

const cache = new Map();
export async function loadGrammar(level) {
  if (cache.has(level)) return cache.get(level);
  const url = level === 'PV' ? PHRASAL_FILE : GRAMMAR_FILES[level];
  if (!url) return [];
  const res = await fetch(url);
  if (!res.ok) throw new Error(`grammar ${res.status}`);
  const raw = await res.json();
  if (raw.schema !== 'family-english-grammar') throw new Error('bad grammar');
  const ids = new Set();
  const topics = (raw.topics || []).map(cleanTopic).filter((x) => x && !ids.has(x.id) && ids.add(x.id));
  cache.set(level, topics);
  return topics;
}

export async function allTopics() {
  const out = [];
  for (const lvl of Object.keys(GRAMMAR_FILES)) out.push(...(await loadGrammar(lvl)));
  out.push(...(await loadGrammar('PV')));
  return out;
}

export async function grammarProgress(profileId) {
  const recs = await run('records', 'readonly', (s) => req2p(s.records.index('byProfileType').getAll([profileId, 'grammar'])));
  return new Map(recs.map((r) => [r.id, r.data]));
}

/** Topic finished (all exercises checked). XP the first time only. */
export async function completeTopic(profileId, topicId, score, total, now = Date.now()) {
  return run('records', 'readwrite', async (s) => {
    const key = recordKey(profileId, 'grammar', topicId);
    const prev = await req2p(s.records.get(key));
    const first = !prev;
    const data = { done: true, at: prev ? prev.data.at : now, last: now, score, total, best: Math.max(score, prev ? prev.data.best : 0) };
    s.records.put({ key, profileId, type: 'grammar', id: topicId, data, updatedAt: now });
    const fun = first ? await applyActivity(s, profileId, 'practice', { now }) : null;
    return { data, fun, first };
  });
}

// Kids' corner logic — pure functions (unit-tested). No numbers are shown to children:
// finishing an activity earns a sticker; XP and streak are kept quietly like every profile.

const S = (v, max = 300) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const T = (v) => v && S(v.en) && (v.ar === undefined || S(v.ar));
const txt = (v) => (T(v) ? { en: v.en, ar: S(v.ar) ? v.ar : '' } : { en: '', ar: '' });
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const TYPES = new Set(['match', 'tap', 'hunt', 'story']);

/** Validate a kids pack (data only). Returns a clean copy or null. */
export function cleanKidsPack(raw) {
  if (!raw || raw.schema !== 'family-english-kids' || !ID.test(raw.id || '')) return null;
  const words = (Array.isArray(raw.words) ? raw.words : [])
    .filter((w) => w && ID.test(w.id || '') && S(w.en, 40) && S(w.ar, 40) && S(w.emoji, 16))
    .map((w) => ({ id: w.id, en: w.en, ar: w.ar, emoji: w.emoji }));
  if (words.length < 3) return null;
  const ids = new Set(words.map((w) => w.id));
  const colours = (Array.isArray(raw.colours) ? raw.colours : [])
    .filter((c) => c && ID.test(c.id || '') && S(c.en, 20) && S(c.ar, 20) && Array.isArray(c.items) && c.items.length)
    .map((c) => ({ id: c.id, en: c.en, ar: c.ar, items: c.items.filter((i) => i && S(i.emoji, 16) && S(i.en, 40)).map((i) => ({ emoji: i.emoji, en: i.en })) }));
  const st = raw.story || {};
  const pages = (Array.isArray(st.pages) ? st.pages : []).filter((p) => p && S(p.emoji, 40) && S(p.en))
    .map((p) => ({ emoji: p.emoji, en: p.en, ar: S(p.ar) ? p.ar : '', words: (p.words || []).filter((w) => ids.has(w)) }));
  const questions = (Array.isArray(st.questions) ? st.questions : [])
    .filter((q) => q && S(q.q) && Array.isArray(q.options) && q.options.every((o) => ids.has(o)) && q.options.includes(q.answer))
    .map((q) => ({ q: q.q, qAr: S(q.qAr) ? q.qAr : '', options: q.options, answer: q.answer }));
  const activities = (Array.isArray(raw.activities) ? raw.activities : [])
    .filter((a) => a && ID.test(a.id || '') && TYPES.has(a.type) && T(a.title))
    .filter((a) => (a.type !== 'hunt' || colours.length) && (a.type !== 'story' || pages.length))
    .map((a) => ({ id: a.id, type: a.type, icon: S(a.icon, 16) ? a.icon : '⭐', title: txt(a.title) }));
  const g = raw.guide || {};
  const guideActs = {};
  for (const a of activities) {
    const x = g.activities && g.activities[a.id];
    if (!x) continue;
    guideActs[a.id] = {
      goal: txt(x.goal), offscreen: txt(x.offscreen),
      steps: (x.steps || []).filter(T).map(txt), say: (x.say || []).filter(T).map(txt),
    };
  }
  return {
    id: raw.id, title: txt(raw.title), words, colours, activities,
    story: { title: txt(st.title), pages, questions },
    guide: { intro: txt(g.intro), activities: guideActs, tips: (g.tips || []).filter(T).map(txt) },
    stickers: (Array.isArray(raw.stickers) ? raw.stickers : []).filter((s) => S(s, 16)).slice(0, 60),
  };
}

/** Easier games for younger children (the optional age range is used only for this). */
export function pairsFor(ageRange) {
  return { '3-5': 3, '6-8': 4, '9-12': 6 }[ageRange] || 4;
}
export function choicesFor(ageRange) {
  return ageRange === '3-5' ? 3 : 4;
}
/** Older children match the picture with the written word instead of two pictures. */
export const matchWithWords = (ageRange) => ageRange === '9-12';

export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Cards for the matching game: [{ key, wordId, face: 'picture'|'word' }]. */
export function dealCards(words, ageRange, rand = Math.random) {
  const chosen = shuffle(words, rand).slice(0, Math.min(pairsFor(ageRange), words.length));
  const cards = chosen.flatMap((w) => [
    { key: `${w.id}-a`, wordId: w.id, face: 'picture' },
    { key: `${w.id}-b`, wordId: w.id, face: matchWithWords(ageRange) ? 'word' : 'picture' },
  ]);
  return shuffle(cards, rand);
}

/** Rounds for "Listen and tap": each has a target and the choices to show. */
export function tapRounds(words, ageRange, rounds = 5, rand = Math.random) {
  const n = Math.min(choicesFor(ageRange), words.length);
  const targets = shuffle(words, rand).slice(0, Math.min(rounds, words.length));
  return targets.map((target) => ({
    target: target.id,
    choices: shuffle([target, ...shuffle(words.filter((w) => w !== target), rand).slice(0, n - 1)], rand).map((w) => w.id),
  }));
}

/** The next sticker not yet owned, or null when the book is full. */
export function nextSticker(all, owned) {
  return all.find((s) => !owned.has(s)) || null;
}

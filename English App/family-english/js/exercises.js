// Pure exercise checking + lesson-content validation (no DOM, unit-tested in tests/run.mjs).
import { normalizeEn } from './srs.js';

/** Check one exercise answer. mcq: option index · gap: text · order: array of tokens. */
export function checkExercise(ex, answer) {
  if (ex.type === 'mcq') return Number(answer) === ex.answer;
  if (ex.type === 'gap') {
    const a = normalizeGap(answer);
    return !!a && ex.accepted.some((x) => normalizeGap(x) === a);
  }
  if (ex.type === 'order') {
    return Array.isArray(answer) && normalizeOrder(answer.join(' ')) === normalizeOrder(ex.answer);
  }
  return false;
}

// Gaps keep short forms like 'm / 're and don't strip articles (an answer may BE "a").
const normalizeGap = (s) => String(s ?? '').toLowerCase().replace(/[’‘`]/g, "'")
  .replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const normalizeOrder = (s) => normalizeGap(s);

/** Sentence count + gentle hints for the writing self-review (not a score). */
export function writingHints(text) {
  const clean = String(text ?? '').trim();
  const sentences = clean ? clean.split(/[.!?]+(?:\s|$)/).map((x) => x.trim()).filter(Boolean) : [];
  return {
    sentences: sentences.length,
    lowerI: /(^|[^a-z'])i([\s']|$)/.test(clean),
    noVerb: sentences.filter((s) => !/\b(am|is|are|'m|'s|'re|isn't|aren't)\b/i.test(s)).length,
    words: clean ? clean.split(/\s+/).length : 0,
  };
}

// ---------- Validation: lesson files are data; anything odd is dropped, never executed ----------

const S = (v, max = 2000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const TXT = (v) => v && typeof v === 'object' && S(v.en) && (v.ar === undefined || S(v.ar));
const txt = (v) => (TXT(v) ? { en: v.en, ar: S(v.ar) ? v.ar : '' } : null);
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;
const TYPES = new Set(['vocab', 'grammar', 'listening', 'speaking', 'roleplay', 'reading', 'writing', 'check']);

export function cleanExercise(e) {
  if (!e || typeof e !== 'object' || !S(e.type, 10)) return null;
  const explain = txt(e.explain) || { en: '', ar: '' };
  if (e.type === 'mcq' && S(e.q, 300) && Array.isArray(e.options) && e.options.length >= 2 && e.options.length <= 6
    && e.options.every((o) => S(o, 200)) && Number.isInteger(e.answer) && e.answer >= 0 && e.answer < e.options.length) {
    return { type: 'mcq', q: e.q, options: e.options, answer: e.answer, explain };
  }
  if (e.type === 'gap' && S(e.q, 300) && Array.isArray(e.accepted) && e.accepted.length && e.accepted.every((a) => S(a, 80))) {
    return { type: 'gap', q: e.q, accepted: e.accepted, explain };
  }
  if (e.type === 'order' && Array.isArray(e.tokens) && e.tokens.length >= 2 && e.tokens.length <= 15
    && e.tokens.every((x) => S(x, 40)) && S(e.answer, 300)) {
    return { type: 'order', tokens: e.tokens, answer: e.answer, explain };
  }
  return null;
}
export const cleanExercises = (list) => (Array.isArray(list) ? list.map(cleanExercise).filter(Boolean).slice(0, 30) : []);

function cleanNodes(nodes) {
  if (!nodes || typeof nodes !== 'object' || !nodes.start) return null;
  const out = {};
  for (const [id, n] of Object.entries(nodes).slice(0, 30)) {
    if (!ID.test(id) || !n || !S(n.en, 300)) return null;
    const choices = Array.isArray(n.choices) ? n.choices.slice(0, 4) : [];
    out[id] = {
      en: n.en, ar: S(n.ar, 300) ? n.ar : '',
      choices: choices.filter((c) => c && S(c.en, 300)).map((c) => ({
        en: c.en, next: S(c.next, 41) ? c.next : null, feedback: txt(c.feedback),
      })),
    };
  }
  // every "next" must point to a real node
  for (const n of Object.values(out)) if (n.choices.some((c) => c.next && !out[c.next])) return null;
  return out;
}

function cleanSection(s) {
  if (!s || !ID.test(s.id || '') || !TYPES.has(s.type) || !TXT(s.title)) return null;
  const base = { id: s.id, type: s.type, title: txt(s.title), intro: txt(s.intro) };
  switch (s.type) {
    case 'vocab':
      return Array.isArray(s.words) && s.words.every((w) => S(w, 64)) ? { ...base, words: s.words.slice(0, 40) } : null;
    case 'grammar':
      return TXT(s.explain) ? {
        ...base, explain: txt(s.explain), mistake: txt(s.mistake),
        examples: Array.isArray(s.examples) ? s.examples.map(txt).filter(Boolean) : [],
        exercises: cleanExercises(s.exercises),
      } : null;
    case 'listening': {
      const script = Array.isArray(s.script) ? s.script.filter((l) => l && S(l.en, 400))
        .map((l) => ({ speaker: S(l.speaker, 30) ? l.speaker : '', en: l.en, ar: S(l.ar, 400) ? l.ar : '' })) : [];
      const speakers = {};
      if (s.speakers && typeof s.speakers === 'object') {
        for (const [k, v] of Object.entries(s.speakers)) {
          const p = v && Number(v.pitch);
          speakers[k] = { pitch: p >= 0.5 && p <= 2 ? p : 1 };
        }
      }
      return script.length ? { ...base, script, speakers, exercises: cleanExercises(s.exercises) } : null;
    }
    case 'speaking': {
      const lines = Array.isArray(s.lines) ? s.lines.filter((l) => l && S(l.en, 300))
        .map((l) => ({ en: l.en, ar: S(l.ar, 300) ? l.ar : '', tip: S(l.tip, 300) ? l.tip : '' })) : [];
      return lines.length ? { ...base, lines } : null;
    }
    case 'roleplay': {
      const variants = Array.isArray(s.variants) ? s.variants.map((v) => {
        const nodes = v && ID.test(v.id || '') && TXT(v.title) ? cleanNodes(v.nodes) : null;
        return nodes ? { id: v.id, title: txt(v.title), nodes } : null;
      }).filter(Boolean) : [];
      return variants.length ? { ...base, variants } : null;
    }
    case 'reading':
      return S(s.text, 5000) ? {
        ...base, text: s.text, textAr: S(s.textAr, 5000) ? s.textAr : '',
        glossary: Array.isArray(s.glossary) ? s.glossary.filter((g) => g && S(g.en, 60) && S(g.ar, 120)) : [],
        exercises: cleanExercises(s.exercises),
      } : null;
    case 'writing':
      return TXT(s.prompt) && S(s.model, 3000) ? {
        ...base, prompt: txt(s.prompt), model: s.model,
        starters: Array.isArray(s.starters) ? s.starters.filter((x) => S(x, 100)) : [],
        checklist: Array.isArray(s.checklist) ? s.checklist.map(txt).filter(Boolean) : [],
      } : null;
    case 'check': {
      const ex = cleanExercises(s.exercises);
      const pass = Number.isInteger(s.pass) && s.pass > 0 && s.pass <= ex.length ? s.pass : Math.ceil(ex.length * 0.6);
      return ex.length ? { ...base, exercises: ex, pass } : null;
    }
    default: return null;
  }
}

export function cleanLesson(raw) {
  if (!raw || raw.schema !== 'family-english-lesson' || !ID.test(raw.id || '') || !TXT(raw.title)) return null;
  const sections = Array.isArray(raw.sections) ? raw.sections.map(cleanSection).filter(Boolean) : [];
  const ids = new Set();
  const unique = sections.filter((s) => !ids.has(s.id) && ids.add(s.id));
  if (!unique.length) return null;
  return {
    id: raw.id, level: S(raw.level, 4) ? raw.level : 'A1', unit: Number.isInteger(raw.unit) ? raw.unit : 1,
    title: txt(raw.title), goals: Array.isArray(raw.goals) ? raw.goals.map(txt).filter(Boolean) : [],
    sections: unique,
  };
}

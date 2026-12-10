// Spaced repetition: a simple, documented schedule (SM-2 style, like a small Anki).
// Pure functions only — no DOM, no database — so it can be unit-tested (tests/run.mjs).
//
// THE SCHEDULE (shown to learners on the Rules screen):
// • Each word starts with a RECOGNITION card (English → meaning).
//   When that card graduates, a RECALL card (meaning → English) unlocks the next day,
//   so both directions are practised but never back-to-back.
// • Learning steps: 1 min → 10 min. "Good" moves to the next step; after the last step
//   the card graduates with a 1-day interval. "Easy" graduates at once with 4 days.
//   "Hard" repeats the step (≈6 min). "Again" goes back to step 1.
// • Review cards: Again → relearn in 10 min, interval halved, ease −0.20.
//   Hard → ×1.2, ease −0.15. Good → × ease (starts 2.5). Easy → × ease × 1.3, ease +0.15.
//   Every successful review grows the interval by at least 1 day. Max 365 days. Ease ≥ 1.3.

export const GRADES = ['again', 'hard', 'good', 'easy'];
export const LEARN_STEPS_MIN = [1, 10];
export const RELEARN_STEP_MIN = 10;
export const HARD_FIRST_STEP_MIN = 6;
export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_INTERVAL = 365;
export const LEARN_AHEAD_MIN = 20; // learning cards due within this window can be shown now

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

/** Device-local calendar day number (days since 1970-01-01 in local time). */
export function localDay(ms = Date.now()) {
  const offsetMin = new Date(ms).getTimezoneOffset();
  return Math.floor((ms - offsetMin * MIN) / DAY);
}

/** 'YYYY-MM-DD' for a local day number. */
export function dayKey(day) {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

export function newCard(wordId, dir) {
  return {
    wordId, dir, state: 'new', step: 0,
    dueAt: 0, dueDay: 0, interval: 0, ease: START_EASE,
    reps: 0, lapses: 0, lastReviewed: 0,
  };
}

export const cardId = (wordId, dir) => `${wordId}:${dir}`;

/**
 * Apply a grade. Returns { card, graduated } where graduated = it just entered review
 * from (first-time) learning, which is the moment a word counts as "learned".
 */
export function schedule(card, grade, now = Date.now()) {
  if (!GRADES.includes(grade)) throw new Error(`bad grade: ${grade}`);
  const today = localDay(now);
  const c = { ...card, reps: card.reps + 1, lastReviewed: now };
  let graduated = false;

  const toReview = (interval) => {
    c.state = 'review';
    c.step = 0;
    c.interval = Math.min(MAX_INTERVAL, Math.max(1, Math.round(interval)));
    c.dueDay = today + c.interval;
    c.dueAt = 0;
  };

  if (c.state === 'new' || c.state === 'learning') {
    c.state = 'learning';
    if (grade === 'again') { c.step = 0; c.dueAt = now + LEARN_STEPS_MIN[0] * MIN; }
    else if (grade === 'hard') {
      c.dueAt = now + (c.step === 0 ? HARD_FIRST_STEP_MIN : LEARN_STEPS_MIN[c.step]) * MIN;
    } else if (grade === 'good') {
      c.step += 1;
      if (c.step >= LEARN_STEPS_MIN.length) { toReview(1); graduated = true; }
      else c.dueAt = now + LEARN_STEPS_MIN[c.step] * MIN;
    } else { toReview(4); graduated = true; }
    return { card: c, graduated };
  }

  if (c.state === 'relearning') {
    if (grade === 'again' || grade === 'hard') c.dueAt = now + RELEARN_STEP_MIN * MIN;
    else toReview(c.interval);
    return { card: c, graduated };
  }

  // state === 'review'
  const prev = Math.max(1, c.interval);
  if (grade === 'again') {
    c.lapses += 1;
    c.ease = Math.max(MIN_EASE, c.ease - 0.2);
    c.interval = Math.max(1, Math.round(prev * 0.5));
    c.state = 'relearning';
    c.dueAt = now + RELEARN_STEP_MIN * MIN;
    return { card: c, graduated };
  }
  let next;
  if (grade === 'hard') { next = prev * 1.2; c.ease = Math.max(MIN_EASE, c.ease - 0.15); }
  else if (grade === 'good') next = prev * c.ease;
  else { next = prev * c.ease * 1.3; c.ease += 0.15; }
  toReview(Math.max(prev + 1, next));
  return { card: c, graduated };
}

/** Short label for what each grade would do, e.g. { again: '1m', good: '1d' }. */
export function previewIntervals(card, now = Date.now()) {
  const out = {};
  for (const g of GRADES) {
    const { card: n } = schedule(card, g, now);
    if (n.state === 'review') out[g] = { days: n.dueDay - localDay(now) };
    else out[g] = { minutes: Math.round((n.dueAt - now) / MIN) };
  }
  return out;
}

/**
 * Build today's queue for one learner.
 * deck: [{ id, ... }] in teaching order · cards: Map(cardId → card)
 * newAllowed: how many NEW words may still be introduced today.
 * Returns { learning, review, fresh, counts } — arrays of { wordId, dir, card, isNew }.
 */
export function buildQueue(deck, cards, newAllowed, now = Date.now()) {
  const today = localDay(now);
  const inDeck = new Set(deck.map((w) => w.id));
  const learning = [];
  const review = [];
  for (const card of cards.values()) {
    if (!inDeck.has(card.wordId)) continue; // word removed from content: keep data, skip it
    if (card.state === 'learning' || card.state === 'relearning') {
      if (card.dueAt <= now + LEARN_AHEAD_MIN * MIN) learning.push({ wordId: card.wordId, dir: card.dir, card, isNew: false });
    } else if (card.state === 'review' || card.state === 'new') {
      // 'new' here = an unlocked recall card (it already has a record)
      if (card.dueDay <= today) review.push({ wordId: card.wordId, dir: card.dir, card, isNew: false });
    }
  }
  learning.sort((a, b) => a.card.dueAt - b.card.dueAt);
  review.sort((a, b) => a.card.dueDay - b.card.dueDay || a.wordId.localeCompare(b.wordId));

  const fresh = [];
  for (const w of deck) {
    if (fresh.length >= newAllowed) break;
    if (!cards.has(cardId(w.id, 'recog'))) fresh.push({ wordId: w.id, dir: 'recog', card: newCard(w.id, 'recog'), isNew: true });
  }
  const unseen = deck.filter((w) => !cards.has(cardId(w.id, 'recog'))).length;
  return {
    learning, review, fresh,
    counts: { learning: learning.length, review: review.length, fresh: fresh.length, unseen },
  };
}

// ---------- Answer checking (multiple legitimate answers) ----------

export function normalizeEn(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(to|a|an|the) /, '');
}

export function normalizeAr(s) {
  return String(s ?? '')
    .replace(/[ً-ْٰـ]/g, '') // tashkeel, dagger alef, tatweel
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^ء-ي0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^ال(?=\S{2,})/, '');
}

export function isAccepted(input, accepted, lang) {
  const norm = lang === 'ar' ? normalizeAr : normalizeEn;
  const x = norm(input);
  if (!x) return false;
  return accepted.some((a) => norm(a) === x);
}

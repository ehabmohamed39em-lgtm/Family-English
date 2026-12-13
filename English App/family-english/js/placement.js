// Provisional placement test logic — pure functions (unit-tested in tests/run.mjs).
//
// HOW IT WORKS (shown to learners on the result screen):
// • The test goes level by level, A1 → C2. Each level has 6 questions:
//   2 vocabulary, 2 grammar, 1 reading, 1 listening (listening only when audio works).
// • You "secure" a level with at least 60% of its questions right (4 of 6, or 3 of 5 without listening).
// • The test stops at the first level you don't secure. That level is your recommended starting point:
//   it's where your learning should begin. Securing every level → C2.
// • A score just one answer away from the line is marked "near the boundary" (less certain).
// • It's a short, provisional estimate: never a certificate, and it does not measure speaking or writing.

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const SKILLS = ['vocab', 'grammar', 'reading', 'listening'];
export const PASS_RATIO = 0.6;

export const passMark = (n) => Math.ceil(n * PASS_RATIO);

const S = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

/** Validate the question bank. Bad items are dropped. Returns { items } or null. */
export function cleanBank(raw) {
  if (!raw || raw.schema !== 'family-english-placement' || !Array.isArray(raw.items)) return null;
  const seen = new Set();
  const items = raw.items.filter((x) => x && S(x.id, 40) && !seen.has(x.id) && seen.add(x.id)
    && LEVELS.includes(x.level) && SKILLS.includes(x.skill) && S(x.q, 300)
    && Array.isArray(x.options) && x.options.length >= 2 && x.options.length <= 5 && x.options.every((o) => S(o, 200))
    && Number.isInteger(x.answer) && x.answer >= 0 && x.answer < x.options.length
    && (x.skill !== 'listening' || S(x.audio, 600))
    && (x.passage === undefined || S(x.passage, 1500)))
    .map((x) => ({
      id: x.id, level: x.level, skill: x.skill, q: x.q, options: x.options, answer: x.answer,
      passage: x.passage || '', audio: x.audio || '',
    }));
  return items.length ? { items } : null;
}

/** The questions for one level, in skill order. Listening is left out when audio can't be used. */
export function stageItems(bank, level, { listening }) {
  return SKILLS.flatMap((sk) => bank.items.filter((x) => x.level === level && x.skill === sk))
    .filter((x) => listening || x.skill !== 'listening');
}

/** answers: Map(itemId → chosen option index, or -1 for "I don't know"). */
export function scoreStage(items, answers) {
  const correct = items.filter((x) => answers.get(x.id) === x.answer).length;
  const total = items.length;
  return { correct, total, passed: total > 0 && correct >= passMark(total) };
}

/** After a stage: keep going to the next level, or stop. */
export function nextLevel(level, stage) {
  if (!stage.passed) return null;
  const i = LEVELS.indexOf(level);
  return i < LEVELS.length - 1 ? LEVELS[i + 1] : null;
}

/**
 * Final result from all stages taken.
 * stages: [{ level, correct, total, passed }] in order. answered: [{ item, chosen }].
 */
export function summarize(stages, answered, { listening }) {
  const failed = stages.find((s) => !s.passed);
  const recommended = failed ? failed.level : LEVELS[LEVELS.length - 1];
  const lastPassed = [...stages].reverse().find((s) => s.passed) || null;
  const nearBoundary = (failed && failed.correct === passMark(failed.total) - 1)
    || (lastPassed && lastPassed.correct === passMark(lastPassed.total));

  const skills = {};
  for (const sk of SKILLS) {
    const items = answered.filter((a) => a.item.skill === sk);
    skills[sk] = (sk === 'listening' && !listening)
      ? { status: 'unassessed' }
      : { status: 'assessed', correct: items.filter((a) => a.chosen === a.item.answer).length, total: items.length };
  }
  const assessed = SKILLS.filter((sk) => skills[sk].status === 'assessed' && skills[sk].total > 0);
  const pct = (sk) => skills[sk].correct / skills[sk].total;
  const strongest = assessed.length ? assessed.reduce((a, b) => (pct(b) > pct(a) ? b : a)) : null;
  const weakest = assessed.length ? assessed.reduce((a, b) => (pct(b) < pct(a) ? b : a)) : null;

  return {
    recommended,
    allSecured: !failed,
    nearBoundary: !!nearBoundary,
    stages: stages.map(({ level, correct, total, passed }) => ({ level, correct, total, passed })),
    skills,
    strongest: strongest !== weakest ? strongest : null,
    weakest: strongest !== weakest ? weakest : null,
    listening: listening ? 'assessed' : 'unassessed',
  };
}

/** The level the learner works at: their own choice if they made one, else the recommendation. */
export const effectiveLevel = (placement) => (placement ? placement.override || placement.recommended : null);

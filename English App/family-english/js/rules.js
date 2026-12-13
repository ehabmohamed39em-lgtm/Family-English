// Fun-layer rules: identical for every profile, so points are fair and comparable.
// Pure functions only (unit-tested in tests/run.mjs). Shown to learners on the Rules screen.

/** XP for each kind of activity. XP = points; there is one currency. */
export const XP = {
  review: 2,           // each review card answered (any grade — effort counts, not correctness)
  sessionComplete: 10, // finishing a review session
  lesson: 30,          // finishing every section of a lesson (once per lesson)
  practice: 5,         // vocabulary, grammar, reading or progress-check section (first time)
  listening: 10,       // listening section (first time)
  speaking: 10,        // listen-and-repeat or role-play section (first time)
  writing: 10,         // writing section (first time)
  examDrill: 15,       // exam milestone
  verbsDrill: 5,       // a finished round of the irregular-verbs drill
  placement: 20,       // finishing the placement test (first time)
  kidsGame: 5,         // Batch 5 (kids see stickers, not numbers)
};

/** Total XP needed to reach a level: 0, 100, 300, 600, 1000, 1500… (50·n·(n−1)). */
export const xpForLevel = (n) => 50 * n * (n - 1);

export function levelForXp(xp) {
  let n = 1;
  while (xpForLevel(n + 1) <= xp) n += 1;
  return n;
}

export function levelProgress(xp) {
  const level = levelForXp(xp);
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, into: xp - base, needed: next - base, toNext: next - xp };
}

/** Forgiving streak: active days count; a gap of ONE missed day keeps the chain alive. */
export const STREAK_MAX_GAP = 2; // days between two active days (2 = one missed day in between)
export const STREAK_MILESTONES = [7, 30, 100];

/**
 * activeDays: day numbers with at least one XP-earning activity. today: day number.
 * Returns { current, alive, missedYesterday, best, lastActive }.
 */
export function streakInfo(activeDays, today) {
  const days = [...new Set(activeDays)].sort((a, b) => b - a);
  const best = bestStreak(days);
  if (!days.length) return { current: 0, alive: false, missedYesterday: false, best, lastActive: null };
  const last = days[0];
  const gap = today - last;
  if (gap > STREAK_MAX_GAP) return { current: 0, alive: false, missedYesterday: false, best, lastActive: last };
  let current = 1;
  for (let i = 1; i < days.length; i++) {
    if (days[i - 1] - days[i] <= STREAK_MAX_GAP) current += 1;
    else break;
  }
  return { current, alive: true, missedYesterday: gap === 2, best: Math.max(best, current), lastActive: last };
}

function bestStreak(daysDesc) {
  let best = 0;
  let run = 0;
  for (let i = 0; i < daysDesc.length; i++) {
    run = i > 0 && daysDesc[i - 1] - daysDesc[i] <= STREAK_MAX_GAP ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

/** Badge catalogue. `test` receives the learner's stats. `soon` = feature not built yet. */
export const BADGES = [
  { id: 'first_review', icon: '🌱', test: (s) => s.reviews >= 1 },
  { id: 'first_session', icon: '🎯', test: (s) => s.sessions >= 1 },
  { id: 'words_10', icon: '📗', test: (s) => s.wordsLearned >= 10 },
  { id: 'words_100', icon: '📚', test: (s) => s.wordsLearned >= 100 },
  { id: 'review_week', icon: '🗓️', test: (s) => s.reviewDaysLast7 >= 7 },
  { id: 'streak_7', icon: '🔥', test: (s) => s.streak >= 7 },
  { id: 'streak_30', icon: '🏅', test: (s) => s.streak >= 30 },
  { id: 'streak_100', icon: '🏆', test: (s) => s.streak >= 100 },
  { id: 'level_5', icon: '⭐', test: (s) => s.level >= 5 },
  { id: 'first_lesson', icon: '📘', test: (s) => s.lessons >= 1 },
  { id: 'first_mock', icon: '🎓', test: (s) => s.mocks >= 1, soon: true },
];

/** Which badges are newly earned, given stats and the set already earned. */
export function newBadges(stats, earnedIds) {
  return BADGES.filter((b) => !earnedIds.has(b.id) && b.test(stats)).map((b) => b.id);
}

// Records XP, streak days and badges for one profile. Tracking ALWAYS happens,
// in play mode and normal mode alike; normal mode only hides it in the interface.
import { run, req2p, recordKey } from './db.js';
import { XP, levelForXp, levelProgress, streakInfo, newBadges, STREAK_MILESTONES } from './rules.js';
import { localDay, dayKey } from './srs.js';

const emptyTotals = () => ({ xp: 0, reviews: 0, sessions: 0, wordsLearned: 0, lessons: 0, mocks: 0, bestStreak: 0 });

const rec = (profileId, type, id, data, now) => ({
  key: recordKey(profileId, type, id), profileId, type, id, data, updatedAt: now,
});

const byType = (s, profileId, type) => req2p(s.records.index('byProfileType').getAll([profileId, type]));

/**
 * Add one activity INSIDE an existing readwrite transaction on 'records' (so the activity and
 * whatever caused it — e.g. a graded card — are saved together or not at all).
 * Returns { xpGain, levelUp, badges, streak, streakMilestone }.
 */
export async function applyActivity(s, profileId, kind, opts = {}) {
  const { now = Date.now(), count = 1, wordsLearned = 0, newIntroduced = 0 } = opts;
  const xpGain = (XP[kind] ?? 0) * count;
  const today = localDay(now);

  const totalsRec = await req2p(s.records.get(recordKey(profileId, 'stat', 'totals')));
  const totals = { ...emptyTotals(), ...(totalsRec ? totalsRec.data : {}) };
  const levelBefore = levelForXp(totals.xp);

  const dayRecs = await byType(s, profileId, 'day');
  const activeBefore = dayRecs.filter((r) => r.data.xp > 0).map((r) => r.data.day);
  const streakBefore = streakInfo(activeBefore, today).current;

  const todayRec = dayRecs.find((r) => r.data.day === today);
  const td = { day: today, xp: 0, reviews: 0, newIntroduced: 0, sessions: 0, ...(todayRec ? todayRec.data : {}) };
  td.xp += xpGain;
  td.newIntroduced += newIntroduced;
  if (kind === 'review') td.reviews += count;
  if (kind === 'sessionComplete') td.sessions += 1;
  s.records.put(rec(profileId, 'day', dayKey(today), td, now));

  totals.xp += xpGain;
  totals.wordsLearned += wordsLearned;
  if (kind === 'review') totals.reviews += count;
  if (kind === 'sessionComplete') totals.sessions += 1;
  if (kind === 'lesson') totals.lessons += 1;

  const active = new Set(activeBefore);
  if (td.xp > 0) active.add(today);
  const streak = streakInfo([...active], today);
  totals.bestStreak = Math.max(totals.bestStreak, streak.best, streak.current);

  const reviewDays = new Set(dayRecs.filter((r) => r.data.reviews > 0).map((r) => r.data.day));
  if (td.reviews > 0) reviewDays.add(today);
  let reviewDaysLast7 = 0;
  for (let d = today - 6; d <= today; d++) if (reviewDays.has(d)) reviewDaysLast7 += 1;

  const level = levelForXp(totals.xp);
  const badgeRecs = await byType(s, profileId, 'badge');
  const earned = new Set(badgeRecs.map((r) => r.id));
  const badges = newBadges({ ...totals, streak: streak.current, level, reviewDaysLast7 }, earned);
  for (const id of badges) s.records.put(rec(profileId, 'badge', id, { earnedAt: now }, now));
  s.records.put(rec(profileId, 'stat', 'totals', totals, now));

  return {
    xpGain,
    levelUp: level > levelBefore ? { from: levelBefore, to: level } : null,
    badges,
    streak: streak.current,
    streakMilestone: STREAK_MILESTONES.find((m) => streakBefore < m && streak.current >= m) || null,
  };
}

/** Everything the home and badge screens need, read in one go. */
export async function funSummary(profileId, now = Date.now()) {
  return run('records', 'readonly', async (s) => {
    const totalsRec = await req2p(s.records.get(recordKey(profileId, 'stat', 'totals')));
    const totals = { ...emptyTotals(), ...(totalsRec ? totalsRec.data : {}) };
    const dayRecs = await byType(s, profileId, 'day');
    const badgeRecs = await byType(s, profileId, 'badge');
    const today = localDay(now);
    const todayRec = dayRecs.find((r) => r.data.day === today);
    const streak = streakInfo(dayRecs.filter((r) => r.data.xp > 0).map((r) => r.data.day), today);
    return {
      totals,
      progress: levelProgress(totals.xp),
      streak: { ...streak, best: Math.max(streak.best, totals.bestStreak) },
      badges: new Map(badgeRecs.map((r) => [r.id, r.data.earnedAt])),
      today: todayRec ? todayRec.data : { xp: 0, reviews: 0, newIntroduced: 0, sessions: 0 },
      hadActivity: dayRecs.length > 0,
    };
  });
}

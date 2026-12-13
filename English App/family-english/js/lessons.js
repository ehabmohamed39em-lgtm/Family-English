// Lesson progress for one learner: which sections are done, scores, and saved writing.
// Finishing a section the FIRST time earns its XP; finishing every section completes the lesson.
import { run, req2p, recordKey } from './db.js';
import { applyActivity } from './gamify.js';
import { newCard, cardId, localDay } from './srs.js';

/** XP kind for each section type (see js/rules.js). */
export const SECTION_XP = {
  vocab: 'practice', grammar: 'practice', reading: 'practice', check: 'practice',
  listening: 'listening', speaking: 'speaking', roleplay: 'speaking', writing: 'writing',
};

const emptyProgress = () => ({ sections: {}, completedAt: null, checkBest: null });

export async function getProgress(profileId, lessonId) {
  const r = await run('records', 'readonly', (s) => req2p(s.records.get(recordKey(profileId, 'lesson', lessonId))));
  return r ? { ...emptyProgress(), ...r.data } : emptyProgress();
}

function mergeFun(results) {
  const out = { xpGain: 0, levelUp: null, badges: [], streak: 0, streakMilestone: null };
  for (const f of results) {
    out.xpGain += f.xpGain;
    out.badges.push(...f.badges);
    out.streak = f.streak;
    if (f.levelUp) out.levelUp = { from: out.levelUp ? out.levelUp.from : f.levelUp.from, to: f.levelUp.to };
    out.streakMilestone = out.streakMilestone || f.streakMilestone;
  }
  return out;
}

/**
 * Mark a section done (or record a new score). All in ONE transaction.
 * Returns { progress, fun, firstTime, lessonCompleted }.
 */
export async function completeSection(profileId, lesson, section, { score = null, total = null } = {}, now = Date.now()) {
  return run('records', 'readwrite', async (s) => {
    const key = recordKey(profileId, 'lesson', lesson.id);
    const existing = await req2p(s.records.get(key));
    const progress = { ...emptyProgress(), ...(existing ? existing.data : {}) };
    const prev = progress.sections[section.id];
    const firstTime = !prev || !prev.done;
    const entry = { done: true, at: prev && prev.at ? prev.at : now, last: now };
    if (score !== null) {
      entry.score = score; entry.total = total;
      entry.best = Math.max(score, prev && prev.best != null ? prev.best : 0);
      if (section.type === 'check') progress.checkBest = Math.max(score, progress.checkBest ?? 0);
    }
    progress.sections = { ...progress.sections, [section.id]: entry };

    const funs = [];
    if (firstTime) funs.push(await applyActivity(s, profileId, SECTION_XP[section.type] || 'practice', { now }));
    let lessonCompleted = false;
    if (!progress.completedAt && lesson.sections.every((sec) => progress.sections[sec.id] && progress.sections[sec.id].done)) {
      progress.completedAt = now;
      lessonCompleted = true;
      funs.push(await applyActivity(s, profileId, 'lesson', { now }));
    }
    s.records.put({ key, profileId, type: 'lesson', id: lesson.id, data: progress, updatedAt: now });
    return { progress, fun: mergeFun(funs), firstTime, lessonCompleted };
  });
}

/** Writing answers stay on this device only. */
export async function getWriting(profileId, id) {
  const r = await run('records', 'readonly', (s) => req2p(s.records.get(recordKey(profileId, 'writing', id))));
  return r ? r.data : { text: '', checked: [] };
}
export function saveWriting(profileId, id, data, now = Date.now()) {
  return run('records', 'readwrite', (s) => req2p(s.records.put({
    key: recordKey(profileId, 'writing', id), profileId, type: 'writing', id,
    data: { text: String(data.text || '').slice(0, 5000), checked: (data.checked || []).slice(0, 20) }, updatedAt: now,
  })));
}

/** Put unit words into this learner's review queue (due today; not counted as "new"). */
export async function addWordsToReview(profileId, wordIds, now = Date.now()) {
  return run('records', 'readwrite', async (s) => {
    let added = 0;
    for (const w of wordIds) {
      const id = cardId(w, 'recog');
      const key = recordKey(profileId, 'srs', id);
      if (await req2p(s.records.get(key))) continue;
      s.records.put({ key, profileId, type: 'srs', id, data: { ...newCard(w, 'recog'), dueDay: localDay(now) }, updatedAt: now });
      added += 1;
    }
    return added;
  });
}

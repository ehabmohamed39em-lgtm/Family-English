// Review data layer: load a learner's cards, grade one card (card + XP + streak + badges
// saved in ONE transaction), finish a session.
import { run, req2p, recordKey } from './db.js';
import { schedule, newCard, cardId, localDay } from './srs.js';
import { applyActivity } from './gamify.js';

export async function loadCards(profileId) {
  const recs = await run('records', 'readonly',
    (s) => req2p(s.records.index('byProfileType').getAll([profileId, 'srs'])));
  return new Map(recs.map((r) => [r.id, r.data]));
}

export async function gradeCard(profileId, item, grade, now = Date.now()) {
  const { card, graduated } = schedule(item.card, grade, now);
  const learnedWord = graduated && item.dir === 'recog';
  const fun = await run('records', 'readwrite', async (s) => {
    s.records.put({
      key: recordKey(profileId, 'srs', cardId(item.wordId, item.dir)),
      profileId, type: 'srs', id: cardId(item.wordId, item.dir), data: card, updatedAt: now,
    });
    if (learnedWord) {
      // Unlock the meaning → English card for tomorrow (never the same day as recognition).
      const rid = cardId(item.wordId, 'recall');
      const existing = await req2p(s.records.get(recordKey(profileId, 'srs', rid)));
      if (!existing) {
        const recall = { ...newCard(item.wordId, 'recall'), dueDay: localDay(now) + 1 };
        s.records.put({ key: recordKey(profileId, 'srs', rid), profileId, type: 'srs', id: rid, data: recall, updatedAt: now });
      }
    }
    return applyActivity(s, profileId, 'review', {
      now, wordsLearned: learnedWord ? 1 : 0, newIntroduced: item.isNew ? 1 : 0,
    });
  });
  return { card, graduated, fun };
}

export function completeSession(profileId, now = Date.now()) {
  return run('records', 'readwrite', (s) => applyActivity(s, profileId, 'sessionComplete', { now }));
}

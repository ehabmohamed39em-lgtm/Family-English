// Kids' progress: plays per activity and stickers. XP/streak are recorded quietly (never shown to the child).
import { run, req2p, recordKey } from './db.js';
import { applyActivity } from './gamify.js';
import { nextSticker } from './kids.js';

export async function getStickers(profileId) {
  const recs = await run('records', 'readonly', (s) => req2p(s.records.index('byProfileType').getAll([profileId, 'sticker'])));
  return new Map(recs.map((r) => [r.id, r.data.earnedAt]));
}

/** Finish an activity: count the play, add quiet XP, give the next sticker (if any left). */
export async function finishActivity(profileId, pack, activityId, now = Date.now()) {
  return run('records', 'readwrite', async (s) => {
    const key = recordKey(profileId, 'kids', activityId);
    const prev = await req2p(s.records.get(key));
    const plays = (prev ? prev.data.plays : 0) + 1;
    s.records.put({ key, profileId, type: 'kids', id: activityId, data: { plays, lastAt: now }, updatedAt: now });
    await applyActivity(s, profileId, 'kidsGame', { now });
    const owned = await req2p(s.records.index('byProfileType').getAll([profileId, 'sticker']));
    const sticker = nextSticker(pack.stickers, new Set(owned.map((r) => r.id)));
    if (sticker) {
      s.records.put({ key: recordKey(profileId, 'sticker', sticker), profileId, type: 'sticker', id: sticker, data: { earnedAt: now, from: activityId }, updatedAt: now });
    }
    return { sticker, plays };
  });
}

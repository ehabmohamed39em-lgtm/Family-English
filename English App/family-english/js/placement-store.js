// Placement results for one learner (device-local). The test result and the learner's own
// choice of level are stored separately, so choosing a level never changes the result.
import { run, req2p, recordKey } from './db.js';
import { applyActivity } from './gamify.js';
import { LEVELS } from './placement.js';

export async function getPlacement(profileId) {
  const r = await run('records', 'readonly', (s) => req2p(s.records.get(recordKey(profileId, 'placement', 'current'))));
  return r ? r.data : null;
}

/** Save a finished attempt. XP only for the first finished test. A retake clears any manual choice. */
export async function saveResult(profileId, result, now = Date.now()) {
  return run('records', 'readwrite', async (s) => {
    const attempts = await req2p(s.records.index('byProfileType').getAll([profileId, 'attempt']));
    const first = !attempts.some((a) => a.id.startsWith('placement-'));
    const attemptId = `placement-${now}`;
    s.records.put({ key: recordKey(profileId, 'attempt', attemptId), profileId, type: 'attempt', id: attemptId, data: { kind: 'placement', at: now, ...result }, updatedAt: now });
    const current = { recommended: result.recommended, override: null, at: now, attemptId, result };
    s.records.put({ key: recordKey(profileId, 'placement', 'current'), profileId, type: 'placement', id: 'current', data: current, updatedAt: now });
    const fun = first ? await applyActivity(s, profileId, 'placement', { now }) : null;
    return { current, fun };
  });
}

export async function setOverride(profileId, level, now = Date.now()) {
  return run('records', 'readwrite', async (s) => {
    const key = recordKey(profileId, 'placement', 'current');
    const r = await req2p(s.records.get(key));
    if (!r) throw new Error('no-placement');
    const data = { ...r.data, override: LEVELS.includes(level) && level !== r.data.recommended ? level : null };
    s.records.put({ ...r, data, updatedAt: now });
    return data;
  });
}

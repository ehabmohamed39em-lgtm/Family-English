// Logic tests for the scheduler and fun-layer rules. Optional: needs Node.js (free).
// Run from the project folder:  node tests/run.mjs
import {
  schedule, newCard, buildQueue, previewIntervals, isAccepted, localDay, cardId, normalizeAr,
} from '../js/srs.js';
import { levelForXp, xpForLevel, levelProgress, streakInfo, newBadges, XP } from '../js/rules.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => {
  if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${info}`); }
};
const MIN = 60000;
const NOW = new Date(2026, 11, 10, 9, 0, 0).getTime(); // 10 Dec 2026 09:00 local
const T = localDay(NOW);

// --- learning steps
let c = newCard('w', 'recog');
let r = schedule(c, 'good', NOW);
ok('new+good → learning step 1, due 10m', r.card.state === 'learning' && r.card.step === 1 && r.card.dueAt === NOW + 10 * MIN);
r = schedule(r.card, 'good', NOW);
ok('second good graduates 1d', r.graduated && r.card.state === 'review' && r.card.interval === 1 && r.card.dueDay === T + 1);
ok('new+easy graduates 4d', schedule(c, 'easy', NOW).card.interval === 4 && schedule(c, 'easy', NOW).graduated);
ok('new+again → 1m', schedule(c, 'again', NOW).card.dueAt === NOW + MIN);
ok('new+hard → 6m, same step', schedule(c, 'hard', NOW).card.dueAt === NOW + 6 * MIN && schedule(c, 'hard', NOW).card.step === 0);

// --- review growth
let rv = { ...newCard('w', 'recog'), state: 'review', interval: 10, ease: 2.5, dueDay: T };
ok('review good ×2.5', schedule(rv, 'good', NOW).card.interval === 25);
ok('review hard ×1.2, ease down', schedule(rv, 'hard', NOW).card.interval === 12 && schedule(rv, 'hard', NOW).card.ease === 2.35);
const easy = schedule(rv, 'easy', NOW).card;
ok('review easy ×ease×1.3, ease up', easy.interval === 33 && Math.abs(easy.ease - 2.65) < 1e-9);
const lapse = schedule(rv, 'again', NOW).card;
ok('review again → relearn, half interval, ease −0.2', lapse.state === 'relearning' && lapse.interval === 5 && Math.abs(lapse.ease - 2.3) < 1e-9 && lapse.lapses === 1);
const back = schedule(lapse, 'good', NOW).card;
ok('relearn good → review at kept interval', back.state === 'review' && back.interval === 5 && back.dueDay === T + 5);
ok('interval grows at least +1', schedule({ ...rv, interval: 1, ease: 1.3 }, 'hard', NOW).card.interval === 2);
ok('max 365 days', schedule({ ...rv, interval: 300 }, 'easy', NOW).card.interval === 365);
ok('ease floor 1.3', schedule({ ...rv, ease: 1.35 }, 'again', NOW).card.ease === 1.3);
const pv = previewIntervals(c, NOW);
ok('preview labels', pv.again.minutes === 1 && pv.good.minutes === 10 && pv.easy.days === 4, JSON.stringify(pv));

// --- queue
const deck = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
const cards = new Map();
cards.set(cardId('a', 'recog'), { ...newCard('a', 'recog'), state: 'review', interval: 3, dueDay: T - 1 });
cards.set(cardId('a', 'recall'), { ...newCard('a', 'recall'), dueDay: T + 1 }); // unlocked tomorrow
cards.set(cardId('b', 'recog'), { ...newCard('b', 'recog'), state: 'learning', dueAt: NOW + 5 * MIN });
cards.set(cardId('c', 'recog'), { ...newCard('c', 'recog'), state: 'review', interval: 9, dueDay: T + 3 });
cards.set(cardId('gone', 'recog'), { ...newCard('gone', 'recog'), state: 'review', dueDay: T - 9 });
let q = buildQueue(deck, cards, 1, NOW);
ok('queue: 1 due review, 1 learning, 1 new (limit), 2 unseen', q.counts.review === 1 && q.counts.learning === 1 && q.counts.fresh === 1 && q.counts.unseen === 2, JSON.stringify(q.counts));
ok('queue: new is first unseen in order (d)', q.fresh[0].wordId === 'd' && q.fresh[0].isNew);
ok('queue: removed word skipped', !q.review.some((x) => x.wordId === 'gone'));
ok('queue: recall not before its day', !q.review.some((x) => x.dir === 'recall'));
q = buildQueue(deck, cards, 1, NOW + 24 * 60 * MIN);
ok('queue: recall appears next day', q.review.some((x) => x.dir === 'recall'));
ok('queue: newAllowed 0 → no new', buildQueue(deck, cards, 0, NOW).counts.fresh === 0);

// --- answers
ok('EN accepts article/to/case', isAccepted('  To Work ', ['work', 'to work'], 'en') && isAccepted('The house.', ['house'], 'en'));
ok('EN rejects wrong', !isAccepted('car', ['house', 'home'], 'en'));
ok('AR accepts hamza/taa/tashkeel variants', isAccepted('شُكرا', ['شكراً'], 'ar') && isAccepted('مدرسه', ['مدرسة'], 'ar') && isAccepted('اسرة', ['أسرة'], 'ar'));
ok('AR al- optional', isAccepted('صبح', ['الصبح'], 'ar') && normalizeAr('النهارده') === 'نهارده');
ok('empty never accepted', !isAccepted('   ', [''], 'en'));

// --- levels
ok('levels 0/100/300/600', xpForLevel(1) === 0 && xpForLevel(2) === 100 && xpForLevel(3) === 300 && xpForLevel(4) === 600);
ok('levelForXp', levelForXp(0) === 1 && levelForXp(99) === 1 && levelForXp(100) === 2 && levelForXp(1000) === 5);
const lp = levelProgress(150);
ok('levelProgress', lp.level === 2 && lp.into === 50 && lp.needed === 200 && lp.toNext === 150);
ok('XP table has review=2', XP.review === 2);

// --- streak (forgiving)
ok('no days → 0', streakInfo([], T).current === 0);
ok('3 straight days incl today → 3', streakInfo([T, T - 1, T - 2], T).current === 3);
ok('one missed day keeps streak', streakInfo([T, T - 2, T - 3], T).current === 3);
ok('missed yesterday still alive', streakInfo([T - 2, T - 3], T).alive && streakInfo([T - 2, T - 3], T).missedYesterday);
ok('two missed days → broken', streakInfo([T - 3, T - 4], T).current === 0 && !streakInfo([T - 3, T - 4], T).alive);
ok('gap of 2 missed days breaks the chain', streakInfo([T, T - 1, T - 4, T - 5], T).current === 2);
ok('best streak remembered', streakInfo([T - 10, T - 11, T - 12, T - 13], T).best === 4);

// --- badges
const none = new Set();
const base = { reviews: 0, sessions: 0, wordsLearned: 0, lessons: 0, mocks: 0, streak: 0, level: 1, reviewDaysLast7: 0 };
ok('no badges at start', newBadges(base, none).length === 0);
ok('first review', newBadges({ ...base, reviews: 1 }, none).join() === 'first_review');
ok('already earned not repeated', newBadges({ ...base, reviews: 1 }, new Set(['first_review'])).length === 0);
ok('streak 7 + review week', ['streak_7', 'review_week'].every((b) => newBadges({ ...base, streak: 7, reviewDaysLast7: 7 }, none).includes(b)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

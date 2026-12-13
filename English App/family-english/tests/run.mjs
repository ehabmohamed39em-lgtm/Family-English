// Logic tests for the scheduler and fun-layer rules. Optional: needs Node.js (free).
// Run from the project folder:  node tests/run.mjs
import {
  schedule, newCard, buildQueue, previewIntervals, isAccepted, localDay, cardId, normalizeAr,
} from '../js/srs.js';
import { levelForXp, xpForLevel, levelProgress, streakInfo, newBadges, XP } from '../js/rules.js';
import { checkExercise, writingHints, cleanLesson } from '../js/exercises.js';
import { readFileSync } from 'node:fs';
import { cleanKidsPack, dealCards, tapRounds, nextSticker, pairsFor } from '../js/kids.js';
import { searchWords, entryToDeckWord, validEntry, familyOf } from '../js/dict.js';
import { checkForm, acceptedForms } from '../js/verbs.js';
import { cleanTopic, GRAMMAR_FILES, PHRASAL_FILE } from '../js/grammar.js';
import { cleanBank, stageItems, scoreStage, nextLevel, summarize, passMark, effectiveLevel, LEVELS } from '../js/placement.js';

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

// --- exercises
ok('mcq', checkExercise({ type: 'mcq', answer: 1 }, 1) && !checkExercise({ type: 'mcq', answer: 1 }, 0));
const g = { type: 'gap', accepted: ["aren't", 'are not'] };
ok('gap accepts variants + curly apostrophe', checkExercise(g, 'Are not') && checkExercise(g, 'aren’t') && !checkExercise(g, 'is not'));
ok('gap does not strip the answer "a"', checkExercise({ type: 'gap', accepted: ['a'] }, 'a'));
ok('gap empty is wrong', !checkExercise(g, '  '));
const o = { type: 'order', answer: 'Are you tired?' };
ok('order', checkExercise(o, ['Are', 'you', 'tired?']) && !checkExercise(o, ['you', 'Are', 'tired?']));
const wh = writingHints('my name is omar. i am happy. We a family');
ok('writing hints', wh.sentences === 3 && wh.lowerI && wh.noVerb === 1, JSON.stringify(wh));
ok('writing hints clean text', (() => { const x = writingHints('I am Omar. We are happy.'); return x.sentences === 2 && !x.lowerI && x.noVerb === 0; })());

// --- lesson validation
const unit = JSON.parse(readFileSync(new URL('../content/a1/unit-01.json', import.meta.url), 'utf8'));
const clean = cleanLesson(unit);
ok('unit 1 valid with 8 sections', clean && clean.sections.length === 8, clean && clean.sections.map((x) => x.type).join());
ok('unit 1 has all core skills', ['vocab', 'grammar', 'listening', 'speaking', 'roleplay', 'reading', 'writing', 'check'].every((tp) => clean.sections.some((x) => x.type === tp)));
ok('role-play has 3 variants (everyday/work/travel)', clean.sections.find((x) => x.type === 'roleplay').variants.length === 3);
const evil = structuredClone(unit);
evil.sections[1].exercises.push({ type: 'mcq', q: '<img src=x onerror=alert(1)>', options: ['a'], answer: 5 });
evil.sections.push({ id: 'bad', type: 'script', title: { en: 'x' } });
const ce = cleanLesson(evil);
ok('invalid exercise + unknown section type dropped', ce.sections.length === 8 && ce.sections[1].exercises.length === unit.sections[1].exercises.length);
const broken = structuredClone(unit);
broken.sections.find((x) => x.type === 'roleplay').variants[0].nodes.start.choices[0].next = 'nowhere';
ok('role-play with a dead link is rejected', cleanLesson(broken).sections.find((x) => x.type === 'roleplay').variants.length === 2);
ok('not a lesson → null', cleanLesson({ schema: 'x' }) === null);
const words = JSON.parse(readFileSync(new URL('../content/starter/a1-starter-01.json', import.meta.url), 'utf8')).sets[0].entries.map((e) => e.id);
ok('unit words exist in the starter deck', clean.sections[0].words.every((w) => words.includes(w)));
ok('XP practice = 5', XP.practice === 5 && XP.lesson === 30);

// --- placement
const bank = cleanBank(JSON.parse(readFileSync(new URL('../content/placement/bank-v1.json', import.meta.url), 'utf8')));
ok('bank: 36 valid items, 6 per level', bank && bank.items.length === 36 && LEVELS.every((l) => bank.items.filter((x) => x.level === l).length === 6));
ok('bank: every level has vocab×2, grammar×2, reading, listening', LEVELS.every((l) => ['vocab', 'vocab', 'grammar', 'grammar', 'reading', 'listening'].join() === stageItems(bank, l, { listening: true }).map((x) => x.skill).join()));
ok('no listening → 5 items per level', stageItems(bank, 'B1', { listening: false }).length === 5);
ok('pass marks 4/6 and 3/5', passMark(6) === 4 && passMark(5) === 3);
const bad = cleanBank({ schema: 'family-english-placement', items: [{ id: 'x', level: 'A1', skill: 'vocab', q: 'q', options: ['a', 'b'], answer: 9 }, { id: 'y', level: 'Z9', skill: 'vocab', q: 'q', options: ['a', 'b'], answer: 0 }] });
ok('bank: invalid items dropped', bad === null);
const ans = (items, nRight) => new Map(items.map((x, i) => [x.id, i < nRight ? x.answer : -1]));
const st = (lvl, n, listening = true) => { const it = stageItems(bank, lvl, { listening }); return { level: lvl, ...scoreStage(it, ans(it, n)), items: it, ans: ans(it, n) }; };
ok('4/6 passes, 3/6 fails, "I don\'t know" is wrong', st('A1', 4).passed && !st('A1', 3).passed);
ok('next level after pass; stop after fail; stop after C2', nextLevel('A1', st('A1', 6)) === 'A2' && nextLevel('A2', st('A2', 1)) === null && nextLevel('C2', st('C2', 6)) === null);
const flat = (stages) => stages.flatMap((s) => s.items.map((item) => ({ item, chosen: s.ans.get(item.id) })));
let stages = [st('A1', 6), st('A2', 5), st('B1', 2)];
let pr = summarize(stages, flat(stages), { listening: true });
ok('recommend first level not secured (B1)', pr.recommended === 'B1' && !pr.allSecured && !pr.nearBoundary, JSON.stringify(pr.stages));
stages = [st('A1', 6), st('A2', 3)];
ok('one answer short → near boundary', summarize(stages, flat(stages), { listening: true }).nearBoundary);
stages = [st('A1', 1)];
ok('weak start → A1', summarize(stages, flat(stages), { listening: true }).recommended === 'A1');
stages = LEVELS.map((l) => st(l, 6));
pr = summarize(stages, flat(stages), { listening: true });
ok('everything secured → C2', pr.recommended === 'C2' && pr.allSecured);
stages = [st('A1', 5, false), st('A2', 1, false)];
pr = summarize(stages, flat(stages), { listening: false });
ok('no audio → listening "unassessed", not zero', pr.skills.listening.status === 'unassessed' && pr.listening === 'unassessed' && pr.skills.vocab.total === 4);
ok('effective level: override wins', effectiveLevel({ recommended: 'B1', override: 'A2' }) === 'A2' && effectiveLevel({ recommended: 'B1', override: null }) === 'B1' && effectiveLevel(null) === null);

// --- kids
const kp = cleanKidsPack(JSON.parse(readFileSync(new URL('../content/kids/animals-01.json', import.meta.url), 'utf8')));
ok('kids pack valid: 8 words, 4 colours, 4 activities, story 5 pages + 2 questions, 12 stickers',
  kp && kp.words.length === 8 && kp.colours.length === 4 && kp.activities.length === 4 && kp.story.pages.length === 5 && kp.story.questions.length === 2 && kp.stickers.length === 12);
ok('teacher guide for every activity', kp.activities.every((a) => kp.guide.activities[a.id] && kp.guide.activities[a.id].steps.length >= 2));
ok('pairs by age: 3, 4, 6; default 4', pairsFor('3-5') === 3 && pairsFor('6-8') === 4 && pairsFor('9-12') === 6 && pairsFor(null) === 4);
const kCards = dealCards(kp.words, '3-5');
ok('3-5: 6 picture cards in pairs', kCards.length === 6 && kCards.every((c) => c.face === 'picture') && new Set(kCards.map((c) => c.wordId)).size === 3);
const big = dealCards(kp.words, '9-12');
ok('9-12: picture ↔ word', big.length === 12 && big.filter((c) => c.face === 'word').length === 6);
const rounds = tapRounds(kp.words, '3-5');
ok('tap rounds: 5, 3 choices, target included, no duplicates', rounds.length === 5 && rounds.every((r) => r.choices.length === 3 && r.choices.includes(r.target) && new Set(r.choices).size === 3));
ok('next sticker in order, null when full', nextSticker(['a', 'b'], new Set(['a'])) === 'b' && nextSticker(['a'], new Set(['a'])) === null);
const evilKids = JSON.parse(readFileSync(new URL('../content/kids/animals-01.json', import.meta.url), 'utf8'));
evilKids.activities.push({ id: 'x', type: 'browser', title: { en: 'x' } });
evilKids.story.questions.push({ q: 'q', options: ['cat', 'unicorn'], answer: 'unicorn' });
const ck = cleanKidsPack(evilKids);
ok('kids pack: unknown activity type + bad question dropped', ck.activities.length === 4 && ck.story.questions.length === 2);

// --- dictionary
const dIdx = JSON.parse(readFileSync(new URL('../content/dict/index.json', import.meta.url), 'utf8'));
const dShards = dIdx.shards.map((sh) => JSON.parse(readFileSync(new URL(`../content/dict/${sh.file}`, import.meta.url), 'utf8')));
const dShard = { entries: dShards.flatMap((x) => x.entries) };
const dTotal = dIdx.shards.reduce((a, sh) => a + sh.count, 0);
ok('dictionary: all entries valid, ids unique, shards of 500', dShard.entries.length === dTotal && dShard.entries.every(validEntry) && new Set(dShard.entries.map((e) => e.id)).size === dTotal && dIdx.shards.every((sh) => sh.count <= 500));
ok('dictionary: every entry has IPA, level, example + Arabic', dShard.entries.every((e) => e.ipa && e.level && e.senses.every((x) => x.example && x.exampleAr && x.ar)));
ok('index matches shards', dIdx.words.length === dTotal && dIdx.total === dTotal && dTotal >= 1000);
ok('no duplicate headwords', new Set(dShard.entries.map((e) => e.headword.toLowerCase())).size === dTotal);
let sr = searchWords(dIdx.words, 'water');
ok('search EN exact first', sr.rows[0].w === 'water');
sr = searchWords(dIdx.words, 'wat');
ok('search EN prefix', sr.rows.some((r) => r.w === 'water') && sr.rows.every((r) => r.w.toLowerCase().includes('wat') || (r.f || []).some((f) => f.startsWith('wat'))));
sr = searchWords(dIdx.words, 'went');
ok('search by inflected form (went → go)', sr.rows[0] && sr.rows[0].w === 'go', sr.rows[0] && sr.rows[0].w);
sr = searchWords(dIdx.words, 'مية');
ok('search Arabic', sr.rows.some((r) => r.w === 'water'));
sr = searchWords(dIdx.words, 'ميه');
ok('search Arabic with spelling variant (ه/ة)', sr.rows.some((r) => r.w === 'water'));
ok('filters: level + pos', searchWords(dIdx.words, '', { level: 'B2' }).rows.every((r) => r.l === 'B2') && searchWords(dIdx.words, '', { pos: 'verb' }).rows.every((r) => r.p.includes('verb')));
const theE = dShard.entries.find((e) => e.headword === 'the');
const waterE = dShard.entries.find((e) => e.headword === 'water');
ok('function words stay out of review deck; content words map', entryToDeckWord(theE) === null && entryToDeckWord(waterE).ar === 'مية' && entryToDeckWord(waterE).pron.ipa.startsWith('/'));
const friendE = dShard.entries.find((e) => e.headword === 'friend');
ok('Arabic alternatives split for answer checking', entryToDeckWord(friendE).arAlt.includes('صديق'));

// --- irregular verbs
const vData = JSON.parse(readFileSync(new URL('../content/grammar/irregular-verbs.json', import.meta.url), 'utf8'));
ok('verbs: 150+ verbs, every one in a group with a tip', vData.verbs.length >= 150 && vData.verbs.every((v) => vData.groups.some((g) => g.id === v.group && g.tip.en && g.tip.ar)));
ok('accepted forms', acceptedForms('got (US: gotten)').join() === 'got,gotten' && acceptedForms('burnt / burned').join() === 'burnt,burned');
ok('checkForm: either spelling, case, both', checkForm('Gotten', 'got (US: gotten)') && checkForm('burned', 'burnt / burned') && checkForm('was/were', 'was / were') && checkForm('were', 'was / were') && !checkForm('goed', 'went') && !checkForm('', 'went'));
const go = vData.verbs.find((v) => v.base === 'go');
ok('go – went – gone with IPA', go.past === 'went' && go.pp === 'gone' && go.ipa.every(Boolean));

// --- course map
const cmap = JSON.parse(readFileSync(new URL('../content/course-map.json', import.meta.url), 'utf8'));
const topics = cmap.areas.flatMap((a) => a.topics);
ok('course map: 10 areas, 150+ topics, every level A1–C2 in grammar, tips everywhere', cmap.areas.length === 10 && topics.length >= 150
  && ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].every((l) => cmap.areas[0].topics.some((x) => x.level === l)) && cmap.areas.every((a) => a.tips.length));
ok('course map: ready topics have links', topics.filter((x) => x.status !== 'planned').every((x) => x.link.startsWith('#/')));

// --- grammar course
const gA1 = JSON.parse(readFileSync(new URL('../content/grammar/a1.json', import.meta.url), 'utf8'));
const gA2 = JSON.parse(readFileSync(new URL('../content/grammar/a2.json', import.meta.url), 'utf8'));
const gA1Topics = gA1.topics.map(cleanTopic);
const gA2Topics = gA2.topics.map(cleanTopic);
const gB1 = JSON.parse(readFileSync(new URL('../content/grammar/b1.json', import.meta.url), 'utf8'));
const gB1Topics = gB1.topics.map(cleanTopic);
const gB2 = JSON.parse(readFileSync(new URL('../content/grammar/b2.json', import.meta.url), 'utf8'));
const gB2Topics = gB2.topics.map(cleanTopic);
const gC1 = JSON.parse(readFileSync(new URL('../content/grammar/c1.json', import.meta.url), 'utf8'));
const gC1Topics = gC1.topics.map(cleanTopic);
const gC2 = JSON.parse(readFileSync(new URL('../content/grammar/c2.json', import.meta.url), 'utf8'));
const gC2Topics = gC2.topics.map(cleanTopic);
const gTopics = [...gA1Topics, ...gA2Topics, ...gB1Topics, ...gB2Topics, ...gC1Topics, ...gC2Topics];
ok('grammar A1: 20 valid topics', gA1Topics.length === 20 && gA1Topics.every(Boolean) && gA1Topics.every((x) => x.level === 'A1'));
ok('grammar A2: 16 valid topics (A2 complete)', gA2.schema === 'family-english-grammar' && gA2Topics.length === 16 && gA2Topics.every(Boolean) && gA2Topics.every((x) => x.level === 'A2'));
ok('grammar topic ids unique across levels', new Set(gTopics.map((x) => x.id)).size === gTopics.length);
ok('every topic: 3+ rules, examples, 4 mistakes, 4+ tips, 10 exercises, table', gTopics.every((x) => x.explain.length >= 3 && x.examples.length >= 5 && x.mistakes.length >= 4 && x.tips.length >= 4 && x.exercises.length === 10 && x.table));
ok('every tip and mistake has Arabic', gTopics.every((x) => x.tips.every((y) => y.ar) && x.mistakes.every((y) => y.why.ar) && x.explain.every((y) => y.ar)));
const orderWords = (s) => s.toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
const selfCheck = (ex) => ex.type === 'mcq' ? checkExercise(ex, ex.answer)
  : ex.type === 'gap' ? ex.accepted.every((a) => checkExercise(ex, a))
  : checkExercise(ex, ex.answer.split(' ')) && orderWords(ex.tokens.join(' ')) === orderWords(ex.answer);
const allEx = [...gTopics.flatMap((x) => x.exercises), ...clean.sections.flatMap((x) => x.exercises || [])];
ok('every exercise answer key is self-consistent (grammar + unit 1)', allEx.every(selfCheck), String(allEx.filter((e) => !selfCheck(e)).map((e) => e.q || e.answer)));
ok('grammar: bad topic rejected', cleanTopic({ id: 'x', level: 'A1' }) === null && cleanTopic({ ...gA1.topics[0], exercises: [] }) === null);

// --- Batch 8: dictionary 1,500 + word families + 7 new grammar topics
const allDict = dShards.flatMap((x) => x.entries);
const byId = new Map(allDict.map((e) => [e.id, e]));
ok('dictionary: 8,000 words in 16 parts', dIdx.total === 8000 && dIdx.shards.length === 16 && allDict.length === 8000);
const withFam = allDict.filter((e) => familyOf(e).length);
ok('word families: 1,000+ words have a family box', withFam.length >= 1000, String(withFam.length));
ok('family members are clean data (word, part of speech, Arabic) and links point to real entries',
  withFam.every((e) => familyOf(e).length === e.family.length && e.family.every((m) => m.a && (m.id === undefined || byId.has(m.id)))));
const happy = allDict.find((e) => e.headword === 'happy');
ok('happy → happiness, unhappy, happily', ['happiness', 'unhappy', 'happily'].every((w) => familyOf(happy).some((m) => m.w === w)));
ok('families are two-way between dictionary words', withFam.every((e) => e.family.filter((m) => m.id).every((m) => byId.get(m.id).family.some((x) => x.id === e.id))));
sr = searchWords(dIdx.words, 'eagerness');
ok('search "eagerness" finds eager (via its family)', sr.rows[0] && sr.rows[0].w === 'eager' && sr.via.get(sr.rows[0].id) === 'eagerness');
sr = searchWords(dIdx.words, 'happiness');
ok('a family word that became an entry is found directly (happiness)', sr.rows[0] && sr.rows[0].w === 'happiness' && !sr.via.has(sr.rows[0].id));
sr = searchWords(dIdx.words, 'water');
ok('exact headword still ranks first', sr.rows[0].w === 'water' && !sr.via.has(sr.rows[0].id));
ok('familyOf drops bad members', familyOf({ family: [{ w: 'ok', p: 'noun', a: 'تمام' }, { w: 'x', p: 'noun', a: 'y', id: 'javascript:1' }, null, { w: '', p: 'noun', a: 'z' }] }).length === 1 && familyOf({}).length === 0);
const newIds = ['g-a1-have-got', 'g-a1-frequency', 'g-a1-can', 'g-a1-imperatives', 'g-a1-question-words', 'g-a1-prepositions-place', 'g-a1-time-prepositions'];
ok('7 new A1 topics present and linked from the course map', newIds.every((id) => gTopics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));

// --- Batch 9: words 1,501–2,000 with families + last 7 A1 topics
ok('word families: 1,400+ words have a family box', withFam.length >= 1400, String(withFam.length));
const pick = (w) => allDict.find((e) => e.headword === w);
ok('new words joined families: paint ↔ painting, electric → electricity, comfortable → uncomfortable',
  familyOf(pick('paint')).some((m) => m.id === 'w-painting') && familyOf(pick('painting')).some((m) => m.id === 'w-paint')
  && familyOf(pick('electric')).some((m) => m.w === 'electricity') && familyOf(pick('comfortable')).some((m) => m.w === 'uncomfortable'));
ok('a word that was only a family member is now a linked entry (useful ↔ use)', familyOf(pick('use')).some((m) => m.id === 'w-useful'));
const a1Ids = ['g-a1-pronouns', 'g-a1-this-that', 'g-a1-some-any', 'g-a1-like-ing', 'g-a1-past-be', 'g-a1-past-regular', 'g-a1-past-irregular'];
ok('7 more A1 topics present and linked from the course map', a1Ids.every((id) => gTopics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('every A1 grammar topic on the map is now ready', cmap.areas[0].topics.filter((x) => x.level === 'A1').every((x) => x.status === 'ready'));

// --- Batch 10: words 2,001–2,500 with families + first 6 A2 topics
ok('word families: 1,650+ words have a family box', withFam.length >= 1650, String(withFam.length));
ok('new words joined families: translate ↔ translation, rely → reliable, opposition → opponent',
  familyOf(pick('translate')).some((m) => m.id === 'w-translation') && familyOf(pick('translation')).some((m) => m.id === 'w-translate')
  && familyOf(pick('rely')).some((m) => m.w === 'reliable') && familyOf(pick('opposition')).some((m) => m.id === 'w-opponent'));
const a2Ids = ['g-a2-past-continuous', 'g-a2-present-perfect', 'g-a2-comparatives', 'g-a2-future', 'g-a2-quantifiers', 'g-a2-adverbs-manner'];
ok('6 A2 topics present and linked from the course map', a2Ids.every((id) => gA2Topics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('grammar loader knows A1, A2 and B1 files', GRAMMAR_FILES.A1 === 'content/grammar/a1.json' && GRAMMAR_FILES.A2 === 'content/grammar/a2.json' && GRAMMAR_FILES.B1 === 'content/grammar/b1.json');

// --- Batch 11: words 2,501–3,000 with families + 7 more A2 topics
ok('word families: 1,950+ words have a family box', withFam.length >= 1950, String(withFam.length));
ok('new words joined families: negotiate → negotiation, exam ↔ examine, inspector → inspection',
  familyOf(pick('negotiation')).some((m) => m.w === 'negotiate') && familyOf(pick('exam')).some((m) => m.id === 'w-examine')
  && familyOf(pick('examine')).some((m) => m.id === 'w-exam') && familyOf(pick('inspector')).some((m) => m.w === 'inspection'));
const a2Ids2 = ['g-a2-should-must', 'g-a2-subject-questions', 'g-a2-possessive-pronouns', 'g-a2-too-enough', 'g-a2-first-conditional', 'g-a2-purpose', 'g-a2-used-to'];
ok('7 more A2 topics present and linked from the course map', a2Ids2.every((id) => gA2Topics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));

// --- Batch 12: words 3,001–3,500 with families + A2 complete + first B1 topics
ok('word families: 2,250+ words have a family box', withFam.length >= 2250, String(withFam.length));
ok('new words joined families: invent → invention, calculate → calculator, explode ↔ explosion',
  familyOf(pick('invent')).some((m) => m.w === 'invention') && familyOf(pick('calculate')).some((m) => m.w === 'calculator')
  && familyOf(pick('explode')).some((m) => m.id === 'w-explosion') && familyOf(pick('explosion')).some((m) => m.id === 'w-explode'));
ok('grammar B1: 18 valid topics', gB1.schema === 'family-english-grammar' && gB1Topics.length === 18 && gB1Topics.every(Boolean) && gB1Topics.every((x) => x.level === 'B1'));
const newIds12 = ['g-a2-relative-clauses', 'g-a2-prepositions-movement', 'g-a2-phrasal-verbs', 'g-b1-perfect-vs-past', 'g-b1-perfect-continuous', 'g-b1-conditionals'];
ok('6 new topics present and linked from the course map', newIds12.every((id) => gTopics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('every A2 grammar topic on the map is now ready', cmap.areas[0].topics.filter((x) => x.level === 'A2').every((x) => x.status === 'ready'));

// --- Batch 13: words 3,501–4,000 with families + 6 more B1 topics
ok('word families: 2,500+ words have a family box', withFam.length >= 2500, String(withFam.length));
ok('new words joined families: persuade → persuasive, pollution → pollute, embarrass ↔ embarrassing',
  familyOf(pick('persuade')).some((m) => m.w === 'persuasive') && familyOf(pick('pollution')).some((m) => m.w === 'pollute')
  && familyOf(pick('embarrass')).some((m) => m.id === 'w-embarrassing') && familyOf(pick('embarrassing')).some((m) => m.id === 'w-embarrass'));
const newIds13 = ['g-b1-past-perfect', 'g-b1-passive', 'g-b1-reported-speech', 'g-b1-deduction', 'g-b1-question-tags', 'g-b1-verb-patterns'];
ok('6 new B1 topics present and linked from the course map', newIds13.every((id) => gB1Topics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));

// --- Batch 14: words 4,001–4,500 with families + 6 more B1 topics
ok('word families: 2,750+ words have a family box', withFam.length >= 2750, String(withFam.length));
ok('new words joined families: injection → inject, resign ↔ resignation, frustrated ↔ frustration',
  familyOf(pick('injection')).some((m) => m.w === 'inject') && familyOf(pick('resign')).some((m) => m.id === 'w-resignation')
  && familyOf(pick('frustrated')).some((m) => m.id === 'w-frustration') && familyOf(pick('frustration')).some((m) => m.id === 'w-frustrated'));
const newIds14 = ['g-b1-future-arrangements', 'g-b1-so-such', 'g-b1-all-both-either', 'g-b1-articles', 'g-b1-indirect-questions', 'g-b1-wish'];
ok('6 new B1 topics present and linked from the course map', newIds14.every((id) => gB1Topics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('search finds a family-only word: inject → injection', (() => { const r = searchWords(dIdx.words, 'inject'); return r.rows.some((x) => x.id === 'w-injection'); })());

// --- Batch 15: words 4,501–5,000 with families + B1 complete + first B2 topics
ok('word families: 3,000+ words have a family box', withFam.length >= 3000, String(withFam.length));
ok('new words joined families: suppress → suppression, unify → unity, regain → gain',
  familyOf(pick('suppress')).some((m) => m.w === 'suppression') && familyOf(pick('unify')).some((m) => m.id === 'w-unity')
  && familyOf(pick('regain')).some((m) => m.id === 'w-gain') && familyOf(pick('gain')).some((m) => m.id === 'w-regain'));
ok('grammar B2: 12 valid topics', gB2.schema === 'family-english-grammar' && gB2.level === 'B2' && gB2Topics.length === 12 && gB2Topics.every(Boolean) && gB2Topics.every((x) => x.level === 'B2'));
ok('grammar loader knows B2', GRAMMAR_FILES.B2 === 'content/grammar/b2.json');
const newIds15 = ['g-b1-used-to', 'g-b1-make-let-allow', 'g-b1-reflexive', 'g-b2-third-conditional', 'g-b2-future-perfect', 'g-b2-wish-past'];
ok('6 new topics present and linked from the course map', newIds15.every((id) => gTopics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('every B1 grammar topic on the map is now ready', cmap.areas[0].topics.filter((x) => x.level === 'B1').every((x) => x.status === 'ready'));

// --- Batch 16: words 5,001–5,500 with families + 6 more B2 topics
ok('word families: 3,300+ words have a family box', withFam.length >= 3300, String(withFam.length));
ok('new words joined families: obey → disobey, polite → impolite, exaggerate → exaggeration, critique ↔ critic',
  familyOf(pick('obey')).some((m) => m.w === 'disobey') && familyOf(pick('polite')).some((m) => m.w === 'impolite')
  && familyOf(pick('exaggerate')).some((m) => m.w === 'exaggeration') && familyOf(pick('critique')).some((m) => m.id === 'w-critic'));
const newIds16 = ['g-b2-passive-all', 'g-b2-reporting-verbs', 'g-b2-non-defining', 'g-b2-modal-perfects', 'g-b2-linking-words', 'g-b2-gerund-infinitive'];
ok('6 new B2 topics present and linked from the course map', newIds16.every((id) => gB2Topics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('search finds a family-only word: disobey → obey', (() => { const r = searchWords(dIdx.words, 'disobey'); return r.rows.some((x) => x.id === 'w-obey'); })());

// --- Batch 17: words 5,501–6,000 with families + B2 complete + first C1 topics
ok('word families: 3,550+ words have a family box', withFam.length >= 3550, String(withFam.length));
ok('new words joined families: optimistic → pessimistic, hesitate → hesitation, inferior ↔ superior',
  familyOf(pick('optimistic')).some((m) => m.w === 'pessimistic') && familyOf(pick('hesitate')).some((m) => m.w === 'hesitation')
  && familyOf(pick('inferior')).some((m) => m.id === 'w-superior') && familyOf(pick('superior')).some((m) => m.id === 'w-inferior'));
ok('grammar C1: 11 valid topics', gC1.schema === 'family-english-grammar' && gC1.level === 'C1' && gC1Topics.length === 11 && gC1Topics.every(Boolean) && gC1Topics.every((x) => x.level === 'C1'));
ok('grammar loader knows C1', GRAMMAR_FILES.C1 === 'content/grammar/c1.json');
const newIds17 = ['g-b2-participle-clauses', 'g-b2-narrative-tenses', 'g-b2-the-more', 'g-c1-inversion', 'g-c1-cleft', 'g-c1-it-is-said'];
ok('6 new topics present and linked from the course map', newIds17.every((id) => gTopics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('every B2 grammar topic on the map is now ready', cmap.areas[0].topics.filter((x) => x.level === 'B2').every((x) => x.status === 'ready'));

// --- Batch 18: words 6,001–6,500 with families + 6 more C1 topics
ok('word families: 3,850+ words have a family box', withFam.length >= 3850, String(withFam.length));
ok('new words joined families: deceive → deception, arrogant → arrogance, contaminate → contamination, extinction → extinct',
  familyOf(pick('deceive')).some((m) => m.w === 'deception') && familyOf(pick('arrogant')).some((m) => m.w === 'arrogance')
  && familyOf(pick('contaminate')).some((m) => m.w === 'contamination') && familyOf(pick('extinction')).some((m) => m.w === 'extinct'));
const newIds18 = ['g-c1-subjunctive', 'g-c1-ellipsis', 'g-c1-nominalisation', 'g-c1-advanced-conditionals', 'g-c1-discourse-hedging', 'g-c1-future-in-past'];
ok('6 new C1 topics present and linked from the course map', newIds18.every((id) => gC1Topics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('search finds a family-only word: deceptive → deceive', (() => { const r = searchWords(dIdx.words, 'deceptive'); return r.rows.some((x) => x.id === 'w-deceive'); })());

// --- Batch 19: words 6,501–7,000 with families + C1 complete + first C2 topics
ok('word families: 4,100+ words have a family box', withFam.length >= 4100, String(withFam.length));
ok('new words joined families: feasible → feasibility, pronounce → pronunciation, robber ↔ robbery',
  familyOf(pick('feasible')).some((m) => m.w === 'feasibility') && familyOf(pick('pronounce')).some((m) => m.w === 'pronunciation')
  && familyOf(pick('robber')).some((m) => m.id === 'w-robbery') && familyOf(pick('robbery')).some((m) => m.id === 'w-robber'));
ok('grammar C2: 4+ valid topics', gC2.schema === 'family-english-grammar' && gC2.level === 'C2' && gC2Topics.length >= 4 && gC2Topics.every(Boolean) && gC2Topics.every((x) => x.level === 'C2'));
ok('grammar loader knows C2', GRAMMAR_FILES.C2 === 'content/grammar/c2.json');
const newIds19 = ['g-c1-rather-better', 'g-c1-fronting', 'g-c2-tense-aspect', 'g-c2-determiners', 'g-c2-stylistic-emphasis', 'g-c2-register'];
ok('6 new topics present and linked from the course map', newIds19.every((id) => gTopics.some((x) => x.id === id) && topics.some((x) => x.link === `#/topic?id=${id}` && x.status === 'ready')));
ok('every C1 grammar topic on the map is now ready', cmap.areas[0].topics.filter((x) => x.level === 'C1').every((x) => x.status === 'ready'));

// --- Batch 20: words 7,001–7,500 with families + C2 complete (grammar A1–C2 done) + first phrasal-verb sets
ok('word families: 4,350+ words have a family box', withFam.length >= 4350, String(withFam.length));
ok('new words joined families: hypocrisy → hypocrite, inaugural → inauguration, coherent → incoherent, sarcasm → sarcastic',
  familyOf(pick('hypocrisy')).some((m) => m.w === 'hypocrite') && familyOf(pick('inaugural')).some((m) => m.w === 'inauguration')
  && familyOf(pick('coherent')).some((m) => m.w === 'incoherent') && familyOf(pick('sarcasm')).some((m) => m.w === 'sarcastic'));
ok('grammar C2: 5 topics, the last one is academic grammar', gC2Topics.length === 5 && gC2Topics.some((x) => x.id === 'g-c2-academic'));
ok('academic grammar is ready on the course map', topics.some((x) => x.link === '#/topic?id=g-c2-academic' && x.status === 'ready'));
ok('grammar course complete: every A1–C2 grammar topic on the map is ready',
  cmap.areas[0].topics.filter((x) => /^(A1|A2|B1|B2|C1|C2)$/.test(x.level) && x.link && x.link.startsWith('#/topic')).every((x) => x.status === 'ready')
  && ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].every((lv) => gTopics.filter((x) => x.level === lv).length > 0));
const pvFile = JSON.parse(readFileSync(new URL('../content/vocab/phrasal.json', import.meta.url), 'utf8'));
const pvTopics = pvFile.topics.map(cleanTopic);
ok('phrasal verbs: file is valid, every set has 10 verbs', pvFile.schema === 'family-english-grammar' && pvFile.level === 'PV' && pvTopics.length >= 3 && pvTopics.every(Boolean)
  && pvTopics.every((x) => x.kind === 'phrasal' && x.table.rows.length === 10 && x.exercises.length === 10));
ok('phrasal verbs: loader path and grammar topics are not marked phrasal', PHRASAL_FILE === 'content/vocab/phrasal.json' && gTopics.every((x) => !x.kind));
ok('phrasal verbs: ids are unique across grammar and phrasal sets', new Set([...gTopics, ...pvTopics].map((x) => x.id)).size === gTopics.length + pvTopics.length);
ok('phrasal verbs: course map links the new page', topics.some((x) => x.link === '#/phrasal' && x.status === 'partial'));

// --- Batch 21: words 7,501–8,000 with families + phrasal-verb sets 4–6
ok('word families: 4,650+ words have a family box', withFam.length >= 4650, String(withFam.length));
ok('new words joined families: resentment → resentful, cynical → cynicism, weld → welder, deter → deterrent',
  familyOf(pick('resentment')).some((m) => m.w === 'resentful') && familyOf(pick('cynical')).some((m) => m.w === 'cynicism')
  && familyOf(pick('weld')).some((m) => m.w === 'welder') && familyOf(pick('deter')).some((m) => m.w === 'deterrent'));
ok('capitalised headwords kept: CV, SUV, Judaism', ['CV', 'SUV', 'Judaism'].every((w) => allDict.some((e) => e.headword === w)));
ok('phrasal verbs: 6 sets (60 verbs), in order', pvTopics.length === 6 && pvTopics.map((x) => x.id).join() === 'g-pv-01-everyday,g-pv-02-work,g-pv-03-people,g-pv-04-travel,g-pv-05-problems,g-pv-06-money'
  && pvTopics.reduce((n, x) => n + x.table.rows.length, 0) === 60);
ok('phrasal verbs: no verb is taught twice across sets', (() => { const v = pvTopics.flatMap((x) => x.table.rows.map((r) => r[0])); return new Set(v).size === v.length; })());
ok('course map: phrasal line says 60 so far', topics.some((x) => x.link === '#/phrasal' && /60 so far/.test(x.title.en)));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

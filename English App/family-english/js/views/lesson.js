// Lessons: level/unit list, unit overview, and one screen per section type.
import { h, setChildren, card, toast, celebrate } from '../ui.js';
import { t, getLang } from '../i18n.js';
import { LEVELS, LESSON_INDEX, loadLesson, loadDeck } from '../content.js';
import { getProgress, completeSection, getWriting, saveWriting, addWordsToReview } from '../lessons.js';
import { checkExercise, writingHints } from '../exercises.js';
import { pickVoice, speak, stopSpeaking, recordingSupported, startRecording } from '../audio.js';
import { celebrateResult } from './review.js';
import { getPlacement } from '../placement-store.js';
import { effectiveLevel } from '../placement.js';
import { loadIndex } from '../dict.js';

const ICON = { vocab: '🔤', grammar: '🧩', listening: '🎧', speaking: '🗣️', roleplay: '🎭', reading: '📖', writing: '✍️', check: '✅' };
const en = (text, attrs = {}) => h('span', { lang: 'en', dir: 'ltr', ...attrs }, text);
const ar = (text, attrs = {}) => h('span', { lang: 'ar', dir: 'rtl', ...attrs }, text);
const L = (obj) => (obj ? (getLang() === 'ar' && obj.ar ? obj.ar : obj.en) : '');
const shuffle = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

/** Arabic support text following the learner's "Arabic help" setting. */
function arabic(text, help) {
  if (!text || help === 'off') return null;
  if (help === 'full') return ar(text, { class: 'ar-help' });
  const btn = h('button', { type: 'button', class: 'btn small ghost' }, t('review.showArabic'));
  btn.addEventListener('click', () => btn.replaceWith(ar(text, { class: 'ar-help' })));
  return btn;
}

/** 🔊 button, only rendered when a usable voice exists. */
function speakBtn(canSpeak, text, opts = {}) {
  if (!canSpeak) return null;
  const b = h('button', { type: 'button', class: 'btn small ghost audio-btn', 'aria-label': `${t('audio.play')}: ${text}` }, '🔊');
  b.addEventListener('click', async () => {
    b.classList.add('speaking');
    await speak(text, opts);
    b.classList.remove('speaking');
  });
  return b;
}

// ---------------- Level / unit list ----------------

export async function learn(ctx) {
  const p = ctx.profile;
  if (p.kind === 'child') return h('div', { class: 'stack' }, h('h1', null, t('learn.title')), card(h('p', null, t('lesson.kidsNote'))));
  const blocks = [];
  for (const lvl of LEVELS) {
    const units = LESSON_INDEX[lvl] || [];
    if (!units.length) {
      blocks.push(h('li', { class: 'level-row muted' }, h('strong', null, t('learn.level', { lvl })), h('span', { class: 'hint' }, t('learn.notReady'))));
      continue;
    }
    for (const u of units) {
      let lesson = null; let prog = null;
      try { lesson = await loadLesson(u.id); prog = await getProgress(p.id, u.id); } catch { /* shown below */ }
      if (!lesson) { blocks.push(h('li', { class: 'level-row' }, h('p', { role: 'alert' }, t('lesson.loadError')))); continue; }
      const done = lesson.sections.filter((s) => prog.sections[s.id] && prog.sections[s.id].done).length;
      blocks.push(h('li', { class: 'level-row' },
        h('div', null,
          h('strong', null, `${t('learn.level', { lvl })} · ${t('learn.unitN', { n: lesson.unit })}`),
          h('p', { class: 'unit-title' }, L(lesson.title)),
          h('progress', { max: lesson.sections.length, value: done, 'aria-hidden': 'true' }),
          h('span', { class: 'hint' }, prog.completedAt ? t('lesson.completed') : t('learn.progress', { done, total: lesson.sections.length })),
        ),
        h('a', { class: 'btn primary', href: `#/lesson?u=${u.id}` }, t('learn.open')),
      ));
    }
  }
  // Placement banner: the learner's level (from the test or their own choice), honest when not ready.
  const pl = await getPlacement(p.id);
  const lvl = effectiveLevel(pl);
  const banner = pl
    ? card(
      h('p', null, h('strong', null, `🧭 ${t('pl.learnBanner', { lvl })}`), ' · ',
        h('span', { class: 'hint' }, pl.override ? t('pl.learnFrom.choice') : t('pl.learnFrom.test'))),
      (LESSON_INDEX[lvl] || []).length ? null : h('p', { class: 'note' }, `🚧 ${t('pl.notReady', { lvl: `\u2066${lvl}\u2069` })} ${t('pl.learnA1')}`),
      h('a', { href: '#/placement?view=result' }, t('pl.home.see')))
    : card(h('p', null, t('pl.home.none')), h('a', { class: 'btn ghost', href: '#/placement' }, `🧭 ${t('pl.home.start')}`));
  let dictTotal = 0;
  try { dictTotal = (await loadIndex()).total; } catch { /* offline before first load */ }
  const tile = (href, icon, title, sub) => h('a', { class: 'tool-tile', href },
    h('span', { class: 'tool-icon', 'aria-hidden': 'true' }, icon), h('strong', null, title), h('span', { class: 'hint' }, sub));
  return h('div', { class: 'stack' },
    h('h1', null, t('learn.title')),
    h('p', { class: 'lead' }, t('learn.intro')),
    banner,
    h('div', { class: 'tool-grid' },
      tile('#/grammar', '🧩', t('gr.title'), t('gr.sub')),
      tile('#/phrasal', '🔗', t('pv.title'), t('pv.sub')),
      tile('#/map', '🗺️', t('learn.map'), t('learn.mapSub')),
      tile('#/dict', '📚', t('learn.dict'), t('learn.dictSub', { n: dictTotal })),
      tile('#/verbs', '🔁', t('learn.verbs'), t('learn.verbsSub'))),
    h('ul', { class: 'level-list', role: 'list' }, blocks),
  );
}

// ---------------- Unit overview + section router ----------------

export async function lesson(ctx) {
  const p = ctx.profile;
  if (p.kind === 'child') { setTimeout(() => ctx.go('home'), 0); return h('div'); }
  let les;
  try { les = await loadLesson(ctx.params.get('u')); } catch {
    return h('div', { class: 'stack' }, h('h1', null, t('learn.title')), card(h('p', { role: 'alert' }, t('lesson.loadError'))));
  }
  if (!les) return h('div', { class: 'stack' }, h('h1', null, t('learn.title')), card(h('p', null, t('lesson.notFound'))));
  const prog = await getProgress(p.id, les.id);
  const secId = ctx.params.get('s');
  const section = les.sections.find((s) => s.id === secId);
  if (section) return sectionScreen(ctx, les, section, prog);

  const isDone = (s) => prog.sections[s.id] && prog.sections[s.id].done;
  const nextSec = les.sections.find((s) => !isDone(s)) || les.sections[0];
  const done = les.sections.filter(isDone).length;
  const check = les.sections.find((s) => s.type === 'check');
  return h('div', { class: 'stack' },
    h('p', { class: 'hint' }, `${t('learn.level', { lvl: les.level })} · ${t('learn.unitN', { n: les.unit })}`),
    h('h1', null, L(les.title)),
    card(h('h2', null, t('lesson.goals')), h('ul', { class: 'steps' }, les.goals.map((g) => h('li', null, L(g))))),
    card(
      h('h2', null, t('lesson.sections')),
      h('ol', { class: 'section-list' }, les.sections.map((s) => h('li', null,
        h('a', { href: `#/lesson?u=${les.id}&s=${s.id}`, class: isDone(s) ? 'done' : '' },
          h('span', { 'aria-hidden': 'true' }, ICON[s.type]), ' ',
          h('span', null, `${t(`sec.${s.type}`)}: ${L(s.title)}`),
          isDone(s) ? h('span', { class: 'tick', 'aria-label': '✓' }, ' ✓') : null),
      ))),
      h('p', { class: 'hint' }, prog.completedAt ? t('lesson.completed') : t('learn.progress', { done, total: les.sections.length })),
      prog.checkBest != null && check ? h('p', { class: 'hint' }, t('lesson.checkBest', { score: prog.checkBest, total: check.exercises.length })) : null,
    ),
    h('a', { class: 'btn primary block big', href: `#/lesson?u=${les.id}&s=${nextSec.id}` },
      prog.completedAt ? t('lesson.review') : done ? t('lesson.continue') : t('lesson.start')),
  );
}

async function sectionScreen(ctx, les, section, prog) {
  const p = ctx.profile;
  const help = p.arabicHelp;
  const canSpeak = !!(await pickVoice());
  const root = h('div', { class: 'stack' });
  const footer = h('div', { class: 'stack tight' });
  const idx = les.sections.indexOf(section);
  const next = les.sections[idx + 1];

  const nav = () => setChildren(footer,
    next ? h('a', { class: 'btn primary block', href: `#/lesson?u=${les.id}&s=${next.id}` }, `${t('lesson.next')} ${ICON[next.type]}`) : null,
    h('a', { class: 'btn ghost block', href: `#/lesson?u=${les.id}` }, t('lesson.backToUnit')),
  );

  // Called by each section when the learner finishes it.
  async function finished(extra = {}) {
    let res;
    try { res = await completeSection(p.id, les, section, extra); } catch { toast(t('err.generic')); return; }
    const play = p.mode === 'play';
    setChildren(footer,
      h('div', { class: 'card done-card', role: 'status' },
        h('strong', null, t('lesson.sectionDone')),
        play && res.fun.xpGain ? h('span', { class: 'xp-pill' }, t('lesson.xp', { xp: res.fun.xpGain })) : null,
        res.lessonCompleted && !play ? h('p', null, t('lesson.completeNormal')) : null,
      ),
    );
    footer.append(...navButtons());
    if (play) {
      await celebrateResult({ ...res.fun, levelUp: null, streakMilestone: null });
      if (res.lessonCompleted) await celebrate({ icon: '📘', title: t('lesson.completeTitle'), body: t('lesson.completeBody') });
      await celebrateResult({ badges: [], levelUp: res.fun.levelUp, streakMilestone: res.fun.streakMilestone });
    }
  }
  const navButtons = () => [
    next ? h('a', { class: 'btn primary block', href: `#/lesson?u=${les.id}&s=${next.id}` }, `${t('lesson.next')} ${ICON[next.type]}`) : null,
    h('a', { class: 'btn ghost block', href: `#/lesson?u=${les.id}` }, t('lesson.backToUnit')),
  ].filter(Boolean);

  const env = { ctx, p, help, canSpeak, les, section, prog, finished };
  let body;
  switch (section.type) {
    case 'vocab': body = await vocabSection(env); break;
    case 'grammar': body = grammarSection(env); break;
    case 'listening': body = listeningSection(env); break;
    case 'speaking': body = speakingSection(env); break;
    case 'roleplay': body = roleplaySection(env); break;
    case 'reading': body = readingSection(env); break;
    case 'writing': body = await writingSection(env); break;
    case 'check': body = checkSection(env); break;
    default: body = h('p', null, t('lesson.notFound'));
  }
  nav();
  setChildren(root,
    h('p', { class: 'hint' }, `${L(les.title)} · ${idx + 1}/${les.sections.length}`),
    h('h1', null, h('span', { 'aria-hidden': 'true' }, `${ICON[section.type]} `), L(section.title)),
    section.intro ? h('p', { class: 'lead' }, L(section.intro)) : null,
    !canSpeak && ['vocab', 'grammar', 'listening', 'speaking', 'roleplay', 'reading'].includes(section.type)
      ? h('p', { class: 'note card' }, `🔇 ${t('audio.noVoice')}`) : null,
    body,
    footer,
  );
  return root;
}

// ---------------- Exercises (mcq / gap / order) ----------------

/** Renders a list of exercises. onAllChecked(score, total) fires once every item is checked. */
export function exerciseList(list, help, onAllChecked) {
  let checked = 0; let score = 0;
  const items = list.map((ex, i) => {
    const box = h('div', { class: 'exercise card' });
    const feedback = h('div', { class: 'feedback', 'aria-live': 'polite' });
    let getAnswer; let lock;
    const qId = `q-${i}-${Math.random().toString(36).slice(2, 7)}`;
    const header = h('p', { class: 'hint' }, t('ex.question', { n: i + 1 }));

    if (ex.type === 'mcq') {
      const fs = h('fieldset', { class: 'radio-list' },
        h('legend', { id: qId }, en(ex.q)),
        ex.options.map((o, oi) => h('label', null,
          h('input', { type: 'radio', name: qId, value: oi }), ' ', en(o))));
      box.append(header, fs);
      getAnswer = () => { const c = fs.querySelector('input:checked'); return c ? Number(c.value) : null; };
      lock = () => fs.querySelectorAll('input').forEach((x) => { x.disabled = true; });
    } else if (ex.type === 'gap') {
      const input = h('input', { type: 'text', id: qId, lang: 'en', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doCheck(); } });
      box.append(header, h('p', { class: 'gap-q' }, en(ex.q)), h('label', { for: qId, class: 'sr-only' }, t('ex.typeHere')), input);
      getAnswer = () => (input.value.trim() ? input.value : null);
      lock = () => { input.readOnly = true; };
    } else {
      const picked = [];
      const tokens = shuffle(ex.tokens);
      const line = h('div', { class: 'order-line', 'aria-live': 'polite', lang: 'en', dir: 'ltr' });
      const pool = h('div', { class: 'order-pool', lang: 'en', dir: 'ltr' });
      let locked = false;
      const draw = () => {
        setChildren(line, picked.length ? picked.map((w, wi) => h('button', {
          type: 'button', class: 'chip-btn', disabled: locked,
          onclick: () => { picked.splice(wi, 1); draw(); },
        }, w)) : h('span', { class: 'hint' }, '…'));
        const remaining = [...tokens];
        picked.forEach((w) => remaining.splice(remaining.indexOf(w), 1));
        setChildren(pool, remaining.map((w) => h('button', {
          type: 'button', class: 'chip-btn', disabled: locked, onclick: () => { picked.push(w); draw(); },
        }, w)));
      };
      box.append(header, h('p', { class: 'hint' }, t('ex.orderHint')), line, pool,
        h('button', { type: 'button', class: 'btn small ghost', onclick: () => { if (!locked) { picked.length = 0; draw(); } } }, t('ex.reset')));
      draw();
      getAnswer = () => (picked.length === tokens.length ? [...picked] : null);
      lock = () => { locked = true; draw(); };
    }

    const checkBtn = h('button', { type: 'button', class: 'btn primary', onclick: () => doCheck() }, t('ex.check'));
    box.append(checkBtn, feedback);

    function doCheck() {
      const a = getAnswer();
      if (a === null) return;
      const ok = checkExercise(ex, a);
      lock();
      checkBtn.remove();
      checked += 1; if (ok) score += 1;
      const answerText = ex.type === 'mcq' ? ex.options[ex.answer] : ex.type === 'gap' ? ex.accepted[0] : ex.answer;
      setChildren(feedback,
        h('p', { class: ok ? 'ok' : 'note' }, ok ? t('ex.correct') : t('ex.wrong')),
        ok ? null : h('p', null, t('ex.answerIs', { answer: '' }), en(answerText)),
        ex.explain.en ? h('p', { class: 'hint' }, en(ex.explain.en)) : null,
        arabic(ex.explain.ar, help),
      );
      if (checked === list.length) onAllChecked(score, list.length);
    }
    return box;
  });
  return h('div', { class: 'stack' }, items);
}

// ---------------- Section types ----------------

async function vocabSection({ p, help, canSpeak, section, finished }) {
  let deck = [];
  try { deck = await loadDeck(); } catch { /* handled below */ }
  const byId = new Map(deck.map((w) => [w.id, w]));
  const words = section.words.map((id) => byId.get(id)).filter(Boolean);
  const meaning = (w) => (help === 'off' ? w.sense : w.ar);
  const quizWords = shuffle(words).slice(0, 4);
  const quiz = quizWords.map((w) => {
    const others = shuffle(words.filter((x) => x !== w)).slice(0, 2);
    const opts = shuffle([w, ...others]);
    return { type: 'mcq', q: t('vocab.quizQ', { word: w.headword }), options: opts.map(meaning), answer: opts.indexOf(w), explain: { en: `${w.headword} = ${w.sense}`, ar: w.ar } };
  });
  const addBtn = h('button', {
    type: 'button', class: 'btn ghost block',
    onclick: async () => {
      const n = await addWordsToReview(p.id, words.map((w) => w.id));
      toast(n ? t('vocab.added', { n }) : t('vocab.alreadyAdded'));
    },
  }, `🔁 ${t('vocab.add')}`);
  return h('div', { class: 'stack' },
    h('ul', { class: 'word-list', role: 'list' }, words.map((w) => h('li', { class: 'card word' },
      h('div', { class: 'row space' },
        h('p', { class: 'word-head' }, en(w.headword), ' ', h('span', { class: 'hint' }, en(`${w.pos} · ${w.pron.ipa}`))),
        speakBtn(canSpeak, w.headword)),
      help === 'off' ? h('p', null, en(w.sense, { class: 'sense' })) : h('p', null, arabic(w.ar, help), ' ', h('span', { class: 'hint' }, en(w.sense))),
      w.example ? h('p', { class: 'example-line' }, en(w.example), ' ', speakBtn(canSpeak, w.example)) : null,
      w.pron.tip ? h('p', { class: 'hint' }, en(`💡 ${w.pron.tip}`)) : null,
    ))),
    addBtn,
    h('h2', null, t('vocab.quiz')),
    exerciseList(quiz, help, (score, total) => finished({ score, total })),
  );
}

function grammarSection({ help, canSpeak, section, finished }) {
  return h('div', { class: 'stack' },
    card(
      h('p', null, en(section.explain.en)),
      arabic(section.explain.ar, help),
      section.mistake ? h('div', { class: 'mistake' },
        h('strong', null, `⚠️ ${t('grammar.mistake')}: `), en(section.mistake.en), ' ', arabic(section.mistake.ar, help)) : null,
    ),
    card(h('h2', null, t('grammar.examples')),
      h('ul', { class: 'examples' }, section.examples.map((ex) => h('li', null,
        h('div', { class: 'row' }, en(ex.en, { class: 'ex-en' }), speakBtn(canSpeak, ex.en)),
        arabic(ex.ar, help))))),
    h('h2', null, t('grammar.practice')),
    exerciseList(section.exercises, help, (score, total) => finished({ score, total })),
  );
}

function listeningSection({ help, canSpeak, section, finished }) {
  const caption = h('p', { class: 'caption', 'aria-live': 'polite', lang: 'en', dir: 'ltr' });
  let captionsOn = true;
  let playing = false;
  const transcript = h('ol', { class: 'transcript', hidden: canSpeak }, section.script.map((l) => h('li', null,
    h('strong', null, `${l.speaker}: `), en(l.en), ' ', arabic(l.ar, help))));
  const toggleT = h('button', { type: 'button', class: 'btn small ghost', 'aria-expanded': String(!canSpeak) },
    canSpeak ? t('audio.transcriptShow') : t('audio.transcriptHide'));
  toggleT.addEventListener('click', () => {
    transcript.hidden = !transcript.hidden;
    toggleT.textContent = transcript.hidden ? t('audio.transcriptShow') : t('audio.transcriptHide');
    toggleT.setAttribute('aria-expanded', String(!transcript.hidden));
  });

  async function playAll(rate) {
    if (playing) return;
    playing = true;
    for (const line of section.script) {
      if (!playing) break;
      caption.textContent = captionsOn ? `${line.speaker}: ${line.en}` : '';
      const pitch = section.speakers[line.speaker] ? section.speakers[line.speaker].pitch : 1;
      await speak(line.en, { pitch, rate });
      await new Promise((r) => setTimeout(r, 350));
    }
    playing = false;
    caption.textContent = '';
  }
  const capBtn = h('button', { type: 'button', class: 'btn small ghost', 'aria-pressed': 'true' }, t('audio.captionsOn'));
  capBtn.addEventListener('click', () => {
    captionsOn = !captionsOn;
    capBtn.textContent = captionsOn ? t('audio.captionsOn') : t('audio.captionsOff');
    capBtn.setAttribute('aria-pressed', String(captionsOn));
    if (!captionsOn) caption.textContent = '';
  });

  return h('div', { class: 'stack' },
    canSpeak ? card(
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => playAll() }, `▶️ ${t('audio.playAll')}`),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => playAll(0.7) }, `🐢 ${t('audio.slow')}`),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => { playing = false; stopSpeaking(); caption.textContent = ''; } }, `⏹ ${t('audio.stop')}`),
      ),
      h('div', { class: 'row' }, capBtn),
      caption,
    ) : null,
    card(toggleT, transcript),
    h('h2', null, t('listen.questions')),
    exerciseList(section.exercises, help, (score, total) => finished({ score, total })),
  );
}

function micMessage(code) {
  return t({ denied: 'speak.denied', nomic: 'speak.nomic', unsupported: 'speak.unsupported' }[code] || 'speak.micError');
}

/** Optional record → stop → play back. Recording lives in memory only. */
function recorder(onError) {
  if (!recordingSupported()) return null;
  const wrap = h('div', { class: 'row recorder' });
  const player = h('div');
  let session = null;
  const btn = h('button', { type: 'button', class: 'btn small ghost' }, `🎙️ ${t('speak.record')}`);
  btn.addEventListener('click', async () => {
    if (session) {
      const url = await session.stop();
      session = null;
      btn.textContent = `🎙️ ${t('speak.record')}`;
      setChildren(player, h('audio', { controls: true, src: url, 'aria-label': t('speak.mine') }));
      return;
    }
    try {
      session = await startRecording();
      btn.textContent = `⏹ ${t('speak.stop')}`;
      setChildren(player, h('span', { class: 'hint', role: 'status' }, t('speak.recording')));
    } catch (e) { session = null; onError(e.code || 'error'); }
  });
  wrap.append(btn, player);
  return wrap;
}

function speakingSection({ help, canSpeak, section, finished }) {
  const micBox = h('p', { class: 'note', role: 'alert' });
  const onMicError = (code) => { micBox.textContent = micMessage(code); };
  const said = new Set();
  const status = h('p', { class: 'hint', role: 'status' }, t('speak.progress', { done: 0, total: section.lines.length }));
  let completed = false;
  const lines = section.lines.map((l, i) => {
    const box = h('input', { type: 'checkbox', id: `said-${i}` });
    box.addEventListener('change', () => {
      if (box.checked) said.add(i); else said.delete(i);
      status.textContent = t('speak.progress', { done: said.size, total: section.lines.length });
      if (!completed && said.size === section.lines.length) { completed = true; finished(); }
    });
    return h('li', { class: 'card speak-line' },
      h('div', { class: 'row space' }, h('p', { class: 'speak-en' }, en(l.en)), speakBtn(canSpeak, l.en)),
      arabic(l.ar, help),
      l.tip ? h('p', { class: 'hint' }, en(`💡 ${l.tip}`)) : null,
      recorder(onMicError),
      h('label', { class: 'said', for: `said-${i}` }, box, ` ✓ ${t('speak.said')}`),
    );
  });
  return h('div', { class: 'stack' },
    h('p', { class: 'note' }, `🔒 ${t('speak.privacy')} ${t('speak.noScore')}`),
    micBox,
    h('ol', { class: 'speak-list', role: 'list' }, lines),
    status,
  );
}

function roleplaySection({ help, canSpeak, section, finished }) {
  const area = h('div', { class: 'stack' });
  let completed = false;
  const chooser = () => setChildren(area,
    h('p', { class: 'note' }, `🎭 ${t('role.scripted')}`),
    h('h2', null, t('role.choose')),
    section.variants.map((v) => h('button', { type: 'button', class: 'btn ghost block', onclick: () => runVariant(v) }, L(v.title))),
    h('p', { class: 'hint' }, t('role.aiTip')),
  );

  function runVariant(v) {
    const log = h('ol', { class: 'chat', 'aria-live': 'polite' });
    const choicesBox = h('div', { class: 'stack tight' });
    const feedback = h('p', { class: 'note', role: 'status' });
    setChildren(area,
      h('h2', null, L(v.title)),
      log, feedback, choicesBox,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small ghost', onclick: () => runVariant(v) }, t('role.restart')),
        h('button', { type: 'button', class: 'btn small ghost', onclick: chooser }, t('role.tryAnother'))),
    );
    const show = (nodeId) => {
      const node = v.nodes[nodeId];
      log.append(h('li', { class: 'bubble them' },
        h('div', { class: 'row' }, en(node.en), speakBtn(canSpeak, node.en)), arabic(node.ar, help)));
      feedback.textContent = '';
      if (!node.choices.length) {
        setChildren(choicesBox, h('p', { class: 'ok' }, t('role.done')));
        if (!completed) { completed = true; finished(); }
        return;
      }
      setChildren(choicesBox,
        h('p', { class: 'label' }, t('role.yourTurn')),
        node.choices.map((c) => h('button', {
          type: 'button', class: 'btn ghost block choice', lang: 'en', dir: 'ltr',
          onclick: () => {
            if (!c.next) {
              feedback.replaceChildren(en(c.feedback ? c.feedback.en : ''), ' ');
              const a = arabic(c.feedback && c.feedback.ar, help); if (a) feedback.append(a);
              return;
            }
            log.append(h('li', { class: 'bubble me' },
              h('strong', null, `${t('role.you')}: `), h('div', { class: 'row' }, en(c.en), speakBtn(canSpeak, c.en))));
            show(c.next);
          },
        }, c.en)),
      );
    };
    show('start');
  }
  chooser();
  return area;
}

function readingSection({ help, canSpeak, section, finished }) {
  return h('div', { class: 'stack' },
    card(
      canSpeak ? h('button', { type: 'button', class: 'btn small ghost', onclick: () => speak(section.text) }, `🔊 ${t('audio.playText')}`) : null,
      h('p', { class: 'reading-text', lang: 'en', dir: 'ltr' }, section.text),
      section.textAr && help !== 'off' ? h('details', null, h('summary', null, t('read.translation')), ar(section.textAr)) : null,
    ),
    section.glossary.length ? card(h('h2', null, t('read.glossary')),
      h('ul', { class: 'glossary' }, section.glossary.map((g) => h('li', null, en(g.en, { class: 'ex-en' }), help !== 'off' ? [' — ', ar(g.ar)] : null)))) : null,
    exerciseList(section.exercises, help, (score, total) => finished({ score, total })),
  );
}

async function writingSection({ p, help, les, section, finished }) {
  const key = `${les.id}:${section.id}`;
  const saved = await getWriting(p.id, key);
  const area = h('textarea', { id: 'w-text', rows: 7, lang: 'en', dir: 'ltr', spellcheck: 'true' });
  area.value = saved.text;
  const hints = h('div', { class: 'hint', 'aria-live': 'polite' });
  const after = h('div', { class: 'stack' });
  const error = h('p', { class: 'error', role: 'alert' });
  const drawHints = () => {
    const r = writingHints(area.value);
    setChildren(hints,
      h('span', null, t('write.hint.sentences', { n: r.sentences })),
      r.lowerI ? h('p', null, t('write.hint.lowerI')) : null,
      r.noVerb ? h('p', null, t('write.hint.noVerb', { n: r.noVerb })) : null);
  };
  let timer = null;
  area.addEventListener('input', () => {
    drawHints();
    clearTimeout(timer);
    timer = setTimeout(() => saveWriting(p.id, key, { text: area.value, checked: saved.checked }), 800);
  });
  drawHints();

  const showModel = () => {
    const checks = section.checklist.map((c, i) => {
      const box = h('input', { type: 'checkbox', id: `wc-${i}`, checked: saved.checked.includes(i) });
      box.addEventListener('change', () => {
        saved.checked = section.checklist.map((_, j) => j).filter((j) => document.getElementById(`wc-${j}`)?.checked);
        saveWriting(p.id, key, { text: area.value, checked: saved.checked });
      });
      return h('li', null, h('label', null, box, ' ', L(c)));
    });
    setChildren(after,
      card(h('h2', null, t('write.model')), h('p', { class: 'reading-text', lang: 'en', dir: 'ltr' }, section.model)),
      card(h('h2', null, t('write.checklist')), h('p', { class: 'hint' }, t('write.self')), h('ul', { class: 'checks' }, checks)),
    );
  };
  if (saved.text.trim()) showModel();

  return h('div', { class: 'stack' },
    card(h('p', null, en(section.prompt.en)), arabic(section.prompt.ar, help),
      section.starters.length ? h('p', { class: 'hint' }, `${t('write.starters')}: `, en(section.starters.join(' · '))) : null),
    h('div', { class: 'field' }, h('label', { for: 'w-text' }, t('write.label')), area, hints),
    error,
    h('button', {
      type: 'button', class: 'btn primary',
      onclick: async () => {
        if (writingHints(area.value).sentences < 1) { error.textContent = t('write.needText'); return; }
        error.textContent = '';
        await saveWriting(p.id, key, { text: area.value, checked: saved.checked });
        toast(t('write.saved'));
        showModel();
        finished();
      },
    }, t('write.save')),
    after,
  );
}

function checkSection(env) {
  const { help, section, finished } = env;
  const wrap = h('div', { class: 'stack' });
  const draw = () => {
    const result = h('div', { 'aria-live': 'polite' });
    setChildren(wrap,
      exerciseList(section.exercises.map((e) => ({ ...e })), help, (score, total) => {
        const pass = score >= section.pass;
        setChildren(result, card(
          h('p', { class: 'xp-pill big' }, t('ex.score', { score, total })),
          h('p', { class: pass ? 'ok' : 'note' }, pass ? t('check.pass') : t('check.retry')),
          h('button', { type: 'button', class: 'btn ghost', onclick: draw }, `🔄 ${t('check.again')}`),
        ));
        finished({ score, total });
      }),
      result,
    );
  };
  draw();
  return wrap;
}

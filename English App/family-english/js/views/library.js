// Library screens: dictionary search, word page, problem reports, irregular verbs (+ drill), course map.
import { h, setChildren, card, toast, bidiText, ltrMixed } from '../ui.js';
import { t, getLang } from '../i18n.js';
import { loadIndex, searchWords, familyOf, getEntry, entryToDeckWord, REVIEW_POS, shardOffline, downloadShard, removeShard } from '../dict.js';
import { loadVerbs, checkForm, drillRound } from '../verbs.js';
import { addWordsToReview } from '../lessons.js';
import { run, req2p, recordKey } from '../db.js';
import { applyActivity } from '../gamify.js';
import { pickVoice, speak } from '../audio.js';
import { celebrateResult } from './review.js';
import { fmtBytes } from '../i18n.js';
import { allTopics, grammarProgress, completeTopic } from '../grammar.js';
import { exerciseList } from './lesson.js';

const en = (text, attrs = {}) => h('span', { lang: 'en', dir: 'ltr', ...attrs }, text);
const ar = (text, attrs = {}) => h('span', { lang: 'ar', dir: 'rtl', ...attrs }, text);
const L = (o) => (o ? (getLang() === 'ar' && o.ar ? o.ar : o.en) : '');
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const sayBtn = (canSpeak, text) => (canSpeak ? h('button', {
  type: 'button', class: 'btn small ghost audio-btn', 'aria-label': `${t('audio.play')}: ${text}`, onclick: () => speak(text),
}, '🔊') : null);
const loadErr = (title) => h('div', { class: 'stack' }, h('h1', null, title), card(h('p', { role: 'alert' }, t('lib.loadError'))));

// ---------------- Dictionary search ----------------

export async function dict(ctx) {
  let idx;
  try { idx = await loadIndex(); } catch { return loadErr(t('dict.title')); }
  const q = h('input', { type: 'search', id: 'd-q', autocomplete: 'off', spellcheck: 'false', dir: 'auto', placeholder: t('dict.placeholder'), value: ctx.params.get('q') || '' });
  const level = h('select', { id: 'd-level', 'aria-label': t('dict.level') },
    h('option', { value: '' }, t('dict.allLevels')), LEVELS.map((l) => h('option', { value: l }, l)));
  const pos = h('select', { id: 'd-pos', 'aria-label': t('dict.pos') },
    h('option', { value: '' }, t('dict.allPos')),
    ['noun', 'verb', 'adjective', 'adverb', 'other'].map((x) => h('option', { value: x }, t(`pos.${x}`))));
  const results = h('div', { 'aria-live': 'polite' });
  let limit = 60;
  const draw = () => {
    const { total, rows, via } = searchWords(idx.words, q.value, { level: level.value, pos: pos.value }, limit);
    setChildren(results,
      h('p', { class: 'hint' }, t('dict.count', { n: total, all: idx.total })),
      h('ul', { class: 'word-results', role: 'list' }, rows.map((r) => h('li', null,
        h('a', { href: `#/word?id=${r.id}`, class: 'word-row' },
          en(r.w, { class: 'wr-head' }),
          h('span', { class: 'badge muted' }, r.l),
          h('span', { class: 'hint wr-pos' }, en(r.p.map((x) => t(`pos.${x}`)).join(' · ')),
            via.has(r.id) ? h('span', { class: 'wr-via' }, ' · 👪 ', t('dict.via', { w: '' }), en(via.get(r.id))) : null),
          ctx.profile && ctx.profile.arabicHelp === 'off' ? null : ar(r.a, { class: 'wr-ar' }))))),
      total > rows.length ? h('button', { type: 'button', class: 'btn ghost block', onclick: () => { limit += 60; draw(); } }, t('dict.more')) : null,
      !total ? h('p', { class: 'note' }, t('dict.none')) : null,
    );
  };
  let timer = null;
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { limit = 60; draw(); }, 150); });
  level.addEventListener('change', () => { limit = 60; draw(); });
  pos.addEventListener('change', () => { limit = 60; draw(); });
  draw();
  return h('div', { class: 'stack' },
    h('h1', null, `📚 ${t('dict.title')}`),
    h('p', { class: 'lead' }, t('dict.intro', { n: idx.total })),
    h('div', { class: 'field' }, h('label', { for: 'd-q', class: 'sr-only' }, t('dict.placeholder')), q),
    h('div', { class: 'row' }, level, pos),
    results,
    h('p', { class: 'hint' }, t('dict.credits')),
  );
}

// ---------------- Word page ----------------

export async function word(ctx) {
  const p = ctx.profile;
  let e;
  try { e = await getEntry(ctx.params.get('id')); } catch { return loadErr(t('dict.title')); }
  if (!e) return h('div', { class: 'stack' }, h('h1', null, t('dict.title')), card(h('p', null, t('dict.notFound'))), h('a', { class: 'btn ghost', href: '#/dict' }, t('dict.back')));
  const canSpeak = !!(await pickVoice());
  const help = p ? p.arabicHelp : 'full';
  const arBit = (text) => {
    if (!text || help === 'off') return null;
    if (help === 'full') return ar(text, { class: 'ar-help' });
    const b = h('button', { type: 'button', class: 'btn small ghost' }, t('review.showArabic'));
    b.addEventListener('click', () => b.replaceWith(ar(text, { class: 'ar-help' })));
    return b;
  };
  const deckWord = entryToDeckWord(e);
  const reportBox = h('div');
  const showReport = () => {
    const area = h('textarea', { id: 'rep-text', rows: 3, dir: 'auto', maxlength: 500 });
    setChildren(reportBox, card(
      h('label', { for: 'rep-text' }, t('dict.reportWhat')), area,
      h('div', { class: 'row' },
        h('button', {
          type: 'button', class: 'btn primary',
          onclick: async () => {
            const note = area.value.trim();
            if (!note) return;
            await saveReport(p ? p.id : 'device', e, note);
            setChildren(reportBox, h('p', { class: 'ok', role: 'status' }, t('dict.reportSaved')), h('a', { href: '#/reports' }, t('dict.reportsLink')));
          },
        }, t('common.save')),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => setChildren(reportBox) }, t('common.cancel')))));
  };
  return h('div', { class: 'stack' },
    h('a', { href: '#/dict', class: 'hint' }, `← ${t('dict.back')}`),
    h('section', { class: 'card word-hero' },
      h('div', { class: 'row space' },
        h('h1', { class: 'word-title' }, en(e.headword)),
        sayBtn(canSpeak, e.headword)),
      h('p', { class: 'hint' },
        en(e.ipaAlt && e.ipaAlt.length ? `/${e.ipa}/ · /${e.ipaAlt[0]}/` : `/${e.ipa}/`), ' ', h('span', { class: 'badge muted' }, 'US'),
        ' · ', h('span', { class: 'badge' }, e.level), ' · ', t('dict.rank', { n: e.n })),
      e.forms && e.forms.length ? h('p', { class: 'hint' }, `${t('dict.forms')}: `, en(e.forms.join(', '))) : null,
    ),
    e.senses.map((s, i) => h('section', { class: 'card sense' },
      h('p', { class: 'hint' }, `${i + 1} · `, en(t(`pos.${s.pos}`) === `pos.${s.pos}` ? s.pos : t(`pos.${s.pos}`)), ' · ', s.level),
      arBit(s.ar) ? h('p', { class: 'sense-ar' }, arBit(s.ar)) : null,
      h('p', null, en(s.def, { class: 'sense' })),
      h('div', { class: 'example' },
        h('div', { class: 'row' }, en(s.example), sayBtn(canSpeak, s.example)),
        arBit(s.exampleAr)),
    )),
    familyBox(familyOf(e), canSpeak, arBit),
    e.tip ? h('section', { class: 'card tip-card' }, h('strong', null, `💡 ${t('dict.tip')}: `), en(e.tip)) : null,
    p && p.kind !== 'child' && deckWord ? h('button', {
      type: 'button', class: 'btn primary block',
      onclick: async () => {
        const n = await addWordsToReview(p.id, [e.id]);
        toast(n ? t('vocab.added', { n }) : t('vocab.alreadyAdded'));
      },
    }, `🔁 ${t('dict.addReview')}`) : null,
    h('button', { type: 'button', class: 'btn ghost block', onclick: showReport }, `🚩 ${t('dict.report')}`),
    reportBox,
  );
}

const posLabel = (x) => (t(`pos.${x}`) === `pos.${x}` ? x : t(`pos.${x}`));

function familyBox(members, canSpeak, arBit) {
  if (!members.length) return null;
  return h('section', { class: 'card family-card', 'aria-labelledby': 'fam-h' },
    h('h2', { id: 'fam-h' }, `👪 ${t('dict.family')}`),
    h('p', { class: 'hint' }, t('dict.familyHint')),
    h('ul', { class: 'family-list', role: 'list' }, members.map((m) => h('li', { class: 'fam-item' },
      m.id ? h('a', { href: `#/word?id=${m.id}`, class: 'fam-word' }, en(m.w)) : en(m.w, { class: 'fam-word' }),
      h('span', { class: 'badge muted fam-pos' }, posLabel(m.p)),
      sayBtn(canSpeak, m.w),
      arBit(m.a) ? h('span', { class: 'fam-ar' }, arBit(m.a)) : null))));
}

async function saveReport(pid, e, note) {
  const now = Date.now();
  const id = `${e.id}-${now}`;
  await run('records', 'readwrite', (s) => req2p(s.records.put({
    key: recordKey(pid, 'report', id), profileId: pid, type: 'report', id,
    data: { wordId: e.id, headword: e.headword, note: note.slice(0, 500), at: now }, updatedAt: now,
  })));
}

export async function reports(ctx) {
  const pid = ctx.profile ? ctx.profile.id : 'device';
  const list = await run('records', 'readonly', (s) => req2p(s.records.index('byProfileType').getAll([pid, 'report'])));
  const text = list.map((r) => `${r.data.headword} (${r.data.wordId}): ${r.data.note}`).join('\n');
  const box = h('textarea', { rows: 8, readonly: true, dir: 'auto', 'aria-label': t('dict.reportsTitle') });
  box.value = text;
  return h('div', { class: 'stack' },
    h('h1', null, `🚩 ${t('dict.reportsTitle')}`),
    h('p', { class: 'lead' }, t('dict.reportsIntro')),
    list.length ? [
      box,
      h('div', { class: 'row' },
        h('button', {
          type: 'button', class: 'btn primary',
          onclick: async () => {
            try { await navigator.clipboard.writeText(text); toast(t('dict.copied')); } catch { box.select(); }
          },
        }, `📋 ${t('dict.copy')}`),
        h('button', {
          type: 'button', class: 'btn ghost',
          onclick: async () => {
            await run('records', 'readwrite', (s) => { for (const r of list) s.records.delete(r.key); });
            toast(t('deleted')); ctx.rerender();
          },
        }, `🗑️ ${t('dict.clearReports')}`)),
    ] : card(h('p', null, t('dict.noReports'))),
  );
}

// ---------------- Irregular verbs ----------------

export async function verbs(ctx) {
  const p = ctx.profile;
  let data;
  try { data = await loadVerbs(); } catch { return loadErr(t('verbs.title')); }
  const canSpeak = !!(await pickVoice());
  const help = p ? p.arabicHelp : 'full';
  const root = h('div', { class: 'stack' });
  const mode = ctx.params.get('drill');
  if (mode !== null && p && p.kind !== 'child') { drill(mode); return root; }

  const levelSel = h('select', { id: 'v-level', 'aria-label': t('dict.level') },
    h('option', { value: '' }, t('dict.allLevels')), LEVELS.map((l) => h('option', { value: l }, l)));
  const q = h('input', { type: 'search', id: 'v-q', placeholder: t('verbs.search'), dir: 'ltr', autocomplete: 'off' });
  const list = h('div');
  const draw = () => {
    const qq = q.value.trim().toLowerCase();
    const show = (v) => (!levelSel.value || v.level === levelSel.value)
      && (!qq || [v.base, v.past, v.pp].some((x) => x.toLowerCase().includes(qq)) || v.ar.includes(q.value.trim()));
    setChildren(list, data.groups.map((g) => {
      const vs = data.verbs.filter((v) => v.group === g.id && show(v));
      if (!vs.length) return null;
      return h('section', { class: 'card verb-group' },
        h('h2', null, L(g.title), ' ', h('span', { class: 'badge muted' }, String(vs.length))),
        h('p', { class: 'tip-line' }, `💡 ${L(g.tip)}`),
        h('div', { class: 'verb-table', role: 'table', 'aria-label': L(g.title) },
          h('div', { class: 'verb-row head', role: 'row' },
            ['verbs.base', 'verbs.past', 'verbs.pp'].map((k) => h('span', { role: 'columnheader' }, t(k))),
            help === 'off' ? null : h('span', { role: 'columnheader', class: 'mcell' }, t('verbs.meaning'))),
          vs.map((v) => h('div', { class: 'verb-row', role: 'row' },
            [v.base, v.past, v.pp].map((f, i) => h('span', { role: 'cell', class: 'vf' },
              en(f, { class: 'vf-w' }), v.ipa && v.ipa[i] ? en(`/${v.ipa[i]}/`, { class: 'vf-ipa' }) : null)),
            help === 'off' ? null : h('span', { role: 'cell', class: 'mcell' }, ar(v.ar)),
            canSpeak ? h('span', { role: 'cell' }, sayBtn(true, `${v.base}, ${v.past.replace(/\(.*?\)/g, '')}, ${v.pp.replace(/\(.*?\)/g, '')}`)) : null,
          ))),
        p && p.kind !== 'child' ? h('a', { class: 'btn small ghost', href: `#/verbs?drill=${g.id}` }, `🎯 ${t('verbs.drillGroup')}`) : null,
      );
    }));
  };
  q.addEventListener('input', draw);
  levelSel.addEventListener('change', draw);
  draw();
  setChildren(root,
    h('h1', null, `🔁 ${t('verbs.title')}`),
    card(h('p', null, L(data.intro)), h('p', { class: 'hint' }, L(data.usage))),
    p && p.kind !== 'child' ? h('a', { class: 'btn primary block big', href: '#/verbs?drill=' }, `🎯 ${t('verbs.drillAll')}`) : null,
    h('div', { class: 'row' }, q, levelSel),
    list,
  );
  return root;

  function drill(groupId) {
    const pool = groupId ? data.verbs.filter((v) => v.group === groupId) : data.verbs.filter((v) => ['A1', 'A2', 'B1'].includes(v.level));
    const round = drillRound(pool, 10);
    let i = 0; let score = 0;
    const next = () => {
      if (i >= round.length) { finish(); return; }
      const v = round[i];
      const past = h('input', { type: 'text', id: 'dr-past', lang: 'en', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      const pp = h('input', { type: 'text', id: 'dr-pp', lang: 'en', dir: 'ltr', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      const fb = h('div', { 'aria-live': 'polite' });
      const nextBtn = h('button', { type: 'button', class: 'btn primary block', hidden: true, onclick: () => { i += 1; next(); } }, t('pl.next'));
      const checkBtn = h('button', {
        type: 'button', class: 'btn primary block',
        onclick: () => {
          if (!past.value.trim() || !pp.value.trim()) return;
          const ok1 = checkForm(past.value, v.past); const ok2 = checkForm(pp.value, v.pp);
          if (ok1 && ok2) score += 1;
          past.readOnly = true; pp.readOnly = true; checkBtn.hidden = true; nextBtn.hidden = false; nextBtn.focus();
          setChildren(fb,
            h('p', { class: ok1 && ok2 ? 'ok' : 'note' }, ok1 && ok2 ? t('ex.correct') : t('ex.wrong')),
            h('p', { class: 'verb-answer' }, en(`${v.base} – ${v.past} – ${v.pp}`)),
            h('p', { class: 'hint' }, `💡 ${L(data.groups.find((g) => g.id === v.group).tip)}`));
          if (canSpeak) speak(`${v.base}, ${v.past.replace(/\(.*?\)/g, '')}, ${v.pp.replace(/\(.*?\)/g, '')}`);
        },
      }, t('ex.check'));
      [past, pp].forEach((inp) => inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); if (!checkBtn.hidden) checkBtn.click(); else nextBtn.click(); } }));
      setChildren(root,
        h('p', { class: 'hint' }, t('verbs.progress', { i: i + 1, n: round.length })),
        h('progress', { max: round.length, value: i, 'aria-hidden': 'true' }),
        h('section', { class: 'card drill' },
          h('h1', { class: 'flash-word' }, en(v.base)),
          help === 'off' ? null : h('p', { class: 'meaning' }, ar(v.ar)),
          h('div', { class: 'field' }, h('label', { for: 'dr-past' }, t('verbs.past')), past),
          h('div', { class: 'field' }, h('label', { for: 'dr-pp' }, t('verbs.pp')), pp),
          checkBtn, fb, nextBtn),
        h('a', { class: 'btn ghost', href: '#/verbs' }, t('verbs.stop')),
      );
      past.focus({ preventScroll: true });
    };
    const finish = async () => {
      let fun = null;
      try { fun = await run('records', 'readwrite', (s) => applyActivity(s, p.id, 'verbsDrill')); } catch { /* optional */ }
      if (fun && p.mode === 'play') await celebrateResult(fun);
      setChildren(root,
        h('h1', null, t('verbs.doneTitle')),
        card(h('p', { class: 'xp-pill big' }, t('ex.score', { score, total: round.length })),
          p.mode === 'play' && fun ? h('p', null, t('lesson.xp', { xp: fun.xpGain })) : null),
        h('a', { class: 'btn primary block', href: `#/verbs?drill=${groupId}`, onclick: (ev) => { ev.preventDefault(); drill(groupId); } }, `🔄 ${t('verbs.again')}`),
        h('a', { class: 'btn ghost block', href: '#/verbs' }, t('verbs.backList')),
      );
    };
    next();
  }
}

// ---------------- Course map ----------------

export async function coursemap() {
  let map;
  try {
    const res = await fetch('content/course-map.json');
    map = await res.json();
    if (map.schema !== 'family-english-course-map') throw new Error('bad');
  } catch { return loadErr(t('map.title')); }
  const all = map.areas.flatMap((a) => a.topics);
  const ready = all.filter((x) => x.status !== 'planned').length;
  const statusChip = (s) => h('span', { class: `status ${s}` }, t(`map.${s}`));
  return h('div', { class: 'stack' },
    h('h1', null, `🗺️ ${t('map.title')}`),
    h('p', { class: 'lead' }, t('map.intro')),
    card(h('p', null, h('strong', null, t('map.progress', { r: ready, n: all.length }))),
      h('progress', { max: all.length, value: ready, 'aria-hidden': 'true' }),
      h('p', { class: 'hint' }, t('map.legend'))),
    map.areas.map((a) => {
      const r = a.topics.filter((x) => x.status !== 'planned').length;
      return h('details', { class: 'card map-area' },
        h('summary', null, h('span', { 'aria-hidden': 'true' }, `${a.icon} `), h('strong', null, L(a.title)), ' ', h('span', { class: 'hint' }, `${r}/${a.topics.length}`)),
        h('div', { class: 'tips' }, h('p', { class: 'label' }, `💡 ${t('map.tips')}`),
          h('ul', { class: 'steps' }, a.tips.map((x) => h('li', null, L(x))))),
        LEVELS.map((lvl) => {
          const ts = a.topics.filter((x) => x.level === lvl);
          if (!ts.length) return null;
          return h('div', { class: 'map-level' },
            h('p', { class: 'label' }, lvl),
            h('ul', { class: 'map-topics' }, ts.map((x) => h('li', null,
              x.link ? h('a', { href: x.link }, bidiText(L(x.title))) : h('span', null, bidiText(L(x.title))), ' ', statusChip(x.status)))));
        }));
    }),
  );
}

// ---------------- Grammar course ----------------

export async function grammar(ctx) {
  const p = ctx.profile;
  let topics;
  try { topics = await allTopics(); } catch { return loadErr(t('gr.title')); }
  const prog = p ? await grammarProgress(p.id) : new Map();
  return h('div', { class: 'stack' },
    h('h1', null, `🧩 ${t('gr.title')}`),
    h('p', { class: 'lead' }, t('gr.intro')),
    LEVELS.map((lvl) => {
      const ts = topics.filter((x) => x.level === lvl && !x.kind);
      if (!ts.length) return null;
      const done = ts.filter((x) => prog.get(x.id)).length;
      return h('section', { class: 'card' },
        h('h2', null, t('learn.level', { lvl }), ' ', h('span', { class: 'hint' }, t('gr.done', { d: done, n: ts.length }))),
        h('ul', { class: 'section-list' }, ts.map((x) => h('li', null,
          h('a', { href: `#/topic?id=${x.id}`, class: prog.get(x.id) ? 'done' : '' },
            bidiText(L(x.title)), prog.get(x.id) ? ` ✓ (${prog.get(x.id).best}/${prog.get(x.id).total})` : '')))));
    }),
    h('p', { class: 'note' }, t('gr.more')),
    h('a', { class: 'btn ghost', href: '#/map' }, `🗺️ ${t('learn.map')}`),
  );
}

/** Phrasal verbs: sets of 10, same topic page and exercises as grammar. */
export async function phrasal(ctx) {
  const p = ctx.profile;
  let topics;
  try { topics = (await allTopics()).filter((x) => x.kind === 'phrasal'); } catch { return loadErr(t('pv.title')); }
  const prog = p ? await grammarProgress(p.id) : new Map();
  const done = topics.filter((x) => prog.get(x.id)).length;
  return h('div', { class: 'stack' },
    h('h1', null, `🔗 ${t('pv.title')}`),
    h('p', { class: 'lead' }, t('pv.intro')),
    h('section', { class: 'card' },
      h('h2', null, t('pv.sets'), ' ', h('span', { class: 'hint' }, t('gr.done', { d: done, n: topics.length }))),
      h('ul', { class: 'section-list pv-list' }, topics.map((x) => h('li', null,
        h('a', { href: `#/topic?id=${x.id}`, class: prog.get(x.id) ? 'done' : '' },
          `${x.level} · `, bidiText(L(x.title)), prog.get(x.id) ? ` ✓ (${prog.get(x.id).best}/${prog.get(x.id).total})` : ''))))),
    h('p', { class: 'note' }, t('pv.more')),
    h('a', { class: 'btn ghost', href: '#/topic?id=g-a2-phrasal-verbs' }, `🧩 ${t('pv.basics')}`),
  );
}

export async function topic(ctx) {
  const p = ctx.profile;
  let topics;
  try { topics = await allTopics(); } catch { return loadErr(t('gr.title')); }
  const tp = topics.find((x) => x.id === ctx.params.get('id'));
  if (!tp) return h('div', { class: 'stack' }, h('h1', null, t('gr.title')), card(h('p', null, t('lesson.notFound'))));
  const help = p ? p.arabicHelp : 'full';
  const canSpeak = !!(await pickVoice());
  const arBit = (text) => {
    if (!text || help === 'off') return null;
    if (help === 'full') return ar(bidiText(text), { class: 'ar-help' });
    const b = h('button', { type: 'button', class: 'btn small ghost' }, t('review.showArabic'));
    b.addEventListener('click', () => b.replaceWith(ar(bidiText(text), { class: 'ar-help' })));
    return b;
  };
  const siblings = topics.filter((x) => (x.kind || '') === (tp.kind || ''));
  const next = siblings[siblings.indexOf(tp) + 1];
  const isPv = tp.kind === 'phrasal';
  const result = h('div', { 'aria-live': 'polite' });
  const exBox = h('div');
  const drawExercises = () => setChildren(exBox, exerciseList(tp.exercises.map((e) => ({ ...e })), help, async (score, total) => {
    let res = null;
    if (p && p.kind !== 'child') { try { res = await completeTopic(p.id, tp.id, score, total); } catch { /* ignore */ } }
    setChildren(result, card(
      h('p', { class: 'xp-pill big' }, t('ex.score', { score, total })),
      h('p', { class: score >= Math.ceil(total * 0.7) ? 'ok' : 'note' }, score >= Math.ceil(total * 0.7) ? t('gr.great') : t('gr.again')),
      p && p.mode === 'play' && res && res.fun ? h('p', null, t('lesson.xp', { xp: res.fun.xpGain })) : null,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn ghost', onclick: () => { setChildren(result); drawExercises(); } }, `🔄 ${t('check.again')}`),
        next ? h('a', { class: 'btn primary', href: `#/topic?id=${next.id}` }, `${t('gr.next')}: `, bidiText(L(next.title))) : null),
    ));
    if (p && p.mode === 'play' && res && res.fun) await celebrateResult(res.fun);
  }));
  drawExercises();
  return h('div', { class: 'stack' },
    h('a', { href: isPv ? '#/phrasal' : '#/grammar', class: 'hint' }, `← ${t(isPv ? 'pv.back' : 'gr.back')}`),
    h('p', { class: 'hint' }, `${t('learn.level', { lvl: tp.level })}`),
    h('h1', null, bidiText(L(tp.title))),
    h('p', { class: 'lead' }, bidiText(L(tp.summary))),
    card(h('h2', null, `📌 ${t('gr.rules')}`), tp.explain.map((x) => h('div', { class: 'gr-para' }, h('p', { dir: 'ltr', lang: 'en', class: 'en-block' }, ltrMixed(x.en)), arBit(x.ar)))),
    tp.table ? card(
      tp.table.caption ? h('h2', null, L(tp.table.caption)) : null,
      h('div', { class: 'gr-table-wrap', dir: 'ltr' }, h('table', { class: 'gr-table', lang: 'en', dir: 'ltr' },
        h('thead', null, h('tr', null, tp.table.head.map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', null, tp.table.rows.map((r) => h('tr', null, r.map((c, i) => (i === 0 ? h('th', { scope: 'row' }, ltrMixed(c)) : h('td', null, ltrMixed(c)))))))))) : null,
    tp.examples.length ? card(h('h2', null, `🗣️ ${t('grammar.examples')}`),
      h('ul', { class: 'examples' }, tp.examples.map((x) => h('li', null,
        h('div', { class: 'row' }, en(x.en, { class: 'ex-en' }), sayBtn(canSpeak, x.en)), arBit(x.ar))))) : null,
    tp.mistakes.length ? card(h('h2', null, `⚠️ ${t('gr.mistakes')}`),
      h('ul', { class: 'mistakes' }, tp.mistakes.map((m) => h('li', null,
        h('p', { dir: 'ltr', lang: 'en', class: 'mistake-line' }, h('span', { class: 'wrong' }, `✗ ${m.wrong}`), ' → ', h('span', { class: 'right' }, `✓ ${m.right}`)),
        h('p', { class: 'hint en-block', dir: 'ltr', lang: 'en' }, ltrMixed(m.why.en)), arBit(m.why.ar))))) : null,
    tp.tips.length ? h('section', { class: 'card tip-card' }, h('h2', null, `💡 ${t('gr.tips')}`),
      h('ul', { class: 'steps' }, tp.tips.map((x) => h('li', null, h('p', { dir: 'ltr', lang: 'en', class: 'en-block' }, ltrMixed(x.en)), arBit(x.ar))))) : null,
    h('h2', null, `✍️ ${t('gr.practice')}`),
    exBox,
    result,
  );
}

// ---------------- Offline dictionary parts (used on the Offline screen) ----------------

export async function dictOfflineCard() {
  let idx;
  try { idx = await loadIndex(); } catch { return null; }
  const rows = await Promise.all(idx.shards.map(async (s, i) => ({ s, i, ok: await shardOffline(s.file) })));
  const box = card(
    h('h2', null, `📚 ${t('dict.offlineTitle')}`),
    h('ul', { class: 'linklist' }, rows.map(({ s, i, ok }) => h('li', { class: 'row space' },
      h('span', null, t('dict.part', { n: i + 1, from: s.from, to: s.to, size: fmtBytes(s.bytes) })),
      ok ? h('span', { class: 'ok' }, `✅ ${t('dict.offlineReady')}`)
        : h('button', {
          type: 'button', class: 'btn small ghost',
          onclick: async (ev) => {
            ev.currentTarget.disabled = true;
            try { await downloadShard(s.file); toast(t('dict.downloaded')); } catch { toast(t('offline.needOnline')); }
          },
        }, `⬇️ ${t('dict.download')}`)))),
  );
  return box;
}
export { removeShard };

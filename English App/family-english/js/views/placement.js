// Placement test: start → staged questions (A1 → C2, stops early) → result with breakdown,
// reasons, retake and the learner's own choice of level.
import { h, setChildren, card, toast, confirmDialog } from '../ui.js';
import { t } from '../i18n.js';
import { loadBank, LESSON_INDEX } from '../content.js';
import { LEVELS, SKILLS, stageItems, scoreStage, nextLevel, summarize, effectiveLevel } from '../placement.js';
import { getPlacement, saveResult, setOverride } from '../placement-store.js';
import { pickVoice, speak, stopSpeaking } from '../audio.js';
import { celebrateResult } from './review.js';

const en = (text, attrs = {}) => h('span', { lang: 'en', dir: 'ltr', ...attrs }, text);
const shuffle = (a) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
const MAX_PLAYS = 2;
// Keep a level code like "B1" in one piece inside Arabic sentences (bidi isolate).
const iso = (x) => `\u2066${x}\u2069`;

export async function placement(ctx) {
  const p = ctx.profile;
  if (p.kind === 'child') { setTimeout(() => ctx.go('home'), 0); return h('div'); }
  const root = h('div', { class: 'stack' });
  let bank;
  try { bank = await loadBank(); } catch {
    return h('div', { class: 'stack' }, h('h1', null, t('pl.title')), card(h('p', { role: 'alert' }, t('pl.loadError'))));
  }
  const canSpeak = !!(await pickVoice());
  const saved = await getPlacement(p.id);

  if (ctx.params.get('view') === 'result' && saved) { await showResult(saved); return root; }
  showStart();
  return root;

  // ---------- start ----------
  function showStart() {
    const listenBox = canSpeak ? h('input', { type: 'checkbox', id: 'pl-listen', checked: true }) : null;
    setChildren(root,
      h('h1', null, `🧭 ${t('pl.title')}`),
      h('p', { class: 'lead' }, t('pl.intro')),
      card(h('ul', { class: 'steps' },
        h('li', null, t('pl.measures')),
        h('li', null, t('pl.notMeasured')),
        h('li', null, t('pl.time')),
        h('li', null, t('pl.dontKnow')))),
      card(listenBox
        ? h('label', { class: 'said', for: 'pl-listen' }, listenBox, ` 🎧 ${t('pl.listenOn')}`)
        : h('p', { class: 'note' }, `🔇 ${t('pl.listenOff')}`)),
      h('p', { class: 'note' }, `ℹ️ ${t('pl.provisional')}`),
      saved ? h('p', null, t('pl.last', { lvl: iso(effectiveLevel(saved)) }), ' · ',
        h('a', { href: '#/placement?view=result' }, t('pl.seeResult'))) : null,
      h('button', {
        type: 'button', class: 'btn primary block big',
        onclick: () => runTest(!!(listenBox && listenBox.checked)),
      }, `▶️ ${t('pl.start')}`),
    );
  }

  // ---------- questions ----------
  function runTest(listening) {
    const stages = [];
    const answered = [];
    let level = 'A1';
    let part = 1;

    const runStage = () => {
      const items = stageItems(bank, level, { listening });
      const answers = new Map();
      let i = 0;
      const ask = () => {
        if (i >= items.length) {
          const sc = scoreStage(items, answers);
          stages.push({ level, ...sc });
          const nxt = nextLevel(level, sc);
          if (nxt) { level = nxt; part += 1; toast(t('pl.harder')); runStage(); } else finish();
          return;
        }
        const item = items[i];
        drawQuestion(item, i, items.length, (chosen) => {
          answers.set(item.id, chosen);
          answered.push({ item, chosen });
          i += 1;
          ask();
        });
      };
      ask();
    };

    function drawQuestion(item, i, n, onAnswer) {
      stopSpeaking();
      let plays = MAX_PLAYS;
      const name = `pl-${item.id}`;
      const next = h('button', { type: 'button', class: 'btn primary block', disabled: true }, t('pl.next'));
      const options = shuffle(item.options.map((o, idx) => ({ o, idx })));
      const fs = h('fieldset', { class: 'radio-list pl-options' },
        h('legend', null, en(item.q)),
        options.map(({ o, idx }) => h('label', { class: 'pl-option' },
          h('input', { type: 'radio', name, value: idx }), ' ', en(o))),
        h('label', { class: 'pl-option idk' }, h('input', { type: 'radio', name, value: -1 }), ' ', t('pl.idk')),
      );
      fs.addEventListener('change', () => { next.disabled = false; });
      let done = false; // guard against double taps while the next screen is being prepared
      next.addEventListener('click', () => {
        const c = fs.querySelector('input:checked');
        if (!c || done) return;
        done = true;
        next.disabled = true;
        fs.disabled = true;
        onAnswer(Number(c.value));
      });

      let audioBox = null;
      if (item.skill === 'listening') {
        const btn = h('button', { type: 'button', class: 'btn primary' }, t('pl.play', { n: plays }));
        btn.addEventListener('click', async () => {
          if (plays <= 0) return;
          plays -= 1;
          btn.disabled = true;
          await speak(item.audio);
          btn.textContent = plays > 0 ? t('pl.play', { n: plays }) : t('pl.noPlays');
          btn.disabled = plays <= 0;
        });
        audioBox = card(btn, h('p', { class: 'hint' }, t('pl.noTranscript')));
      }

      setChildren(root,
        h('p', { class: 'hint' }, t('pl.part', { p: part, i: i + 1, n })),
        h('progress', { max: n, value: i, 'aria-hidden': 'true' }),
        h('h1', { class: 'sr-only' }, t('pl.title')),
        audioBox,
        item.passage ? card(h('p', { class: 'reading-text', lang: 'en', dir: 'ltr' }, item.passage)) : null,
        h('section', { class: 'card' }, fs),
        next,
        h('button', {
          type: 'button', class: 'btn ghost',
          onclick: async () => {
            const ok = await confirmDialog({ title: t('pl.quitTitle'), body: t('pl.quitBody'), confirmLabel: t('pl.quitYes') });
            if (ok) { stopSpeaking(); showStart(); }
          },
        }, t('pl.quit')),
      );
      const first = fs.querySelector('input');
      if (first) first.focus({ preventScroll: true });
    }

    async function finish() {
      const result = summarize(stages, answered, { listening });
      let res;
      try { res = await saveResult(p.id, result); } catch { toast(t('err.generic')); return; }
      if (p.mode === 'play' && res.fun) await celebrateResult(res.fun);
      await showResult(res.current);
    }

    runStage();
  }

  // ---------- result ----------
  async function showResult(current, message = '') {
    const r = current.result;
    const eff = effectiveLevel(current);
    const ready = (lvl) => (LESSON_INDEX[lvl] || []).length > 0;
    const status = h('p', { class: 'ok', role: 'status' }, message);

    const skillRow = (sk) => {
      const s = r.skills[sk];
      if (s.status === 'unassessed') {
        return h('li', { class: 'skill-row' }, h('span', null, t(`pl.skill.${sk}`)), h('span', { class: 'hint' }, t('pl.unassessed')));
      }
      return h('li', { class: 'skill-row' },
        h('span', null, t(`pl.skill.${sk}`)),
        h('progress', { max: Math.max(1, s.total), value: s.correct, 'aria-hidden': 'true' }),
        h('span', { class: 'hint' }, t('pl.skillScore', { c: s.correct, t: s.total })));
    };

    const overrideSel = h('select', { id: 'pl-override' },
      h('option', { value: '' }, t('pl.useRecommended', { lvl: current.recommended })),
      LEVELS.filter((l) => l !== current.recommended).map((l) => h('option', { value: l, selected: current.override === l }, l)));
    overrideSel.addEventListener('change', async () => {
      const data = await setOverride(p.id, overrideSel.value || null);
      await showResult(data, data.override
        ? t('pl.overrideSaved', { lvl: iso(data.override), rec: iso(data.recommended) })
        : t('pl.overrideCleared', { lvl: iso(data.recommended) }));
      const sel = root.querySelector('#pl-override');
      if (sel) sel.focus();
    });

    setChildren(root,
      h('h1', null, t('pl.resultTitle')),
      h('section', { class: 'card level-hero' },
        h('p', { class: 'hint' }, t('pl.recommended')),
        h('p', { class: 'level-big' }, current.recommended, ' ', h('span', { class: 'badge muted' }, t('pl.provisionalTag'))),
        h('p', null, t(`lvl.${current.recommended}`)),
        current.override ? h('p', { class: 'note' }, `👉 ${t('pl.chosen', { lvl: iso(current.override) })}`) : null,
        r.nearBoundary ? h('p', { class: 'note' }, `⚖️ ${t('pl.near')}`) : null,
      ),
      card(
        h('h2', null, t('pl.skills')),
        h('ul', { class: 'skill-list' }, SKILLS.map(skillRow)),
        r.strongest ? h('p', null, t('pl.strongest', { skill: t(`pl.skill.${r.strongest}`) })) : null,
        r.weakest ? h('p', null, t('pl.weakest', { skill: t(`pl.skill.${r.weakest}`) })) : null,
      ),
      card(
        h('h2', null, t('pl.why')),
        h('ul', { class: 'steps' }, r.stages.map((s) => h('li', null,
          h('strong', { dir: 'ltr' }, s.level), ' · ',
          t(s.passed ? 'pl.stageSecured' : 'pl.stageNot', { c: s.correct, t: s.total })))),
        r.allSecured ? h('p', null, t('pl.allSecured')) : null,
        h('details', null, h('summary', null, t('pl.how')),
          h('ul', { class: 'steps' }, ['pl.how1', 'pl.how2', 'pl.how3'].map((k) => h('li', null, t(k))))),
      ),
      ready(eff)
        ? card(h('p', { class: 'ok' }, t('pl.lessonsReady', { lvl: iso(eff) })),
          h('a', { class: 'btn primary block', href: '#/learn' }, t('pl.openLessons', { lvl: eff })))
        : card(h('p', null, `🚧 ${t('pl.notReady', { lvl: iso(eff) })}`),
          h('a', { class: 'btn primary block', href: '#/learn' }, t('pl.practiseA1'))),
      card(
        h('h2', null, t('pl.override')),
        h('p', { class: 'hint' }, t('pl.overrideHint')),
        h('label', { for: 'pl-override', class: 'sr-only' }, t('pl.override')),
        overrideSel,
        status,
      ),
      h('p', { class: 'note' }, `ℹ️ ${t('pl.provisional')} ${t('pl.notMeasured')}`),
      h('button', { type: 'button', class: 'btn ghost block', onclick: showStart }, `🔄 ${t('pl.retake')}`),
      h('p', { class: 'hint' }, t('pl.retakeNote')),
    );
  }
}

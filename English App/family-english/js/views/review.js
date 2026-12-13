// Daily review session: start screen → cards (both directions) → summary.
import { h, setChildren, card, toast, celebrate } from '../ui.js';
import { t } from '../i18n.js';
import { loadDeck } from '../content.js';
import { loadCards, gradeCard, completeSession } from '../review.js';
import { buildQueue, previewIntervals, isAccepted, GRADES, LEARN_AHEAD_MIN } from '../srs.js';
import { funSummary } from '../gamify.js';
import { pickVoice, speak } from '../audio.js';
import { updateProfile, DAILY_NEW } from '../profiles.js';

const en = (text, attrs = {}) => h('span', { lang: 'en', dir: 'ltr', ...attrs }, text);
const ar = (text, attrs = {}) => h('span', { lang: 'ar', dir: 'rtl', ...attrs }, text);

export async function review(ctx) {
  const p = ctx.profile;
  if (p.kind === 'child') { setTimeout(() => ctx.go('home'), 0); return h('div'); }

  let deck;
  try { deck = await loadDeck(); } catch {
    return h('div', { class: 'stack' }, h('h1', null, t('review.title')), card(h('p', { role: 'alert' }, t('review.loadError'))));
  }
  const byId = new Map(deck.map((w) => [w.id, w]));
  const canSpeak = !!(await pickVoice());
  const sayBtn = (text) => (canSpeak ? h('button', {
    type: 'button', class: 'btn small ghost audio-btn', 'aria-label': `${t('audio.play')}: ${text}`,
    onclick: () => speak(text),
  }, '🔊') : null);
  const root = h('div', { class: 'stack' });
  let profile = p;

  async function showStart() {
    const cards = await loadCards(profile.id);
    const sum = await funSummary(profile.id);
    const allowed = Math.max(0, profile.dailyNew - sum.today.newIntroduced);
    const q = buildQueue(deck, cards, allowed);
    const total = q.counts.learning + q.counts.review + q.counts.fresh;

    const newSelect = h('select', { id: 'r-new' },
      DAILY_NEW.map((n) => h('option', { value: n, selected: n === profile.dailyNew }, String(n))));
    newSelect.addEventListener('change', async () => {
      profile = await updateProfile(profile.id, { dailyNew: Number(newSelect.value) });
      showStart();
    });

    setChildren(root, 
      h('h1', null, t('review.startTitle')),
      card(
        h('ul', { class: 'checklist' },
          h('li', null, `🔁 ${t('review.due', { n: q.counts.review })}`),
          q.counts.learning ? h('li', null, `🌀 ${t('review.learning', { n: q.counts.learning })}`) : null,
        ),
        h('div', { class: 'field' },
          h('label', { for: 'r-new' }, t('review.newToday')),
          newSelect,
          h('p', { class: 'hint' }, t('review.newHint', { unseen: q.counts.unseen, done: sum.today.newIntroduced })),
        ),
        total
          ? h('button', { type: 'button', class: 'btn primary block big', onclick: () => runSession(q) }, `▶️ ${t('review.start', { n: total })}`)
          : h('div', null,
            h('p', { class: 'ok' }, t('review.nothing')),
            h('p', { class: 'note' }, q.counts.unseen ? t('review.nothingNew') : t('review.allSeen'))),
      ),
      h('p', { class: 'hint' }, t('review.keys')),
    );
  }

  function runSession(q) {
    // Learning first, then reviews with one new word after every 3 reviews.
    const queue = [...q.learning];
    const rev = [...q.review];
    const fresh = [...q.fresh];
    while (rev.length || fresh.length) {
      queue.push(...rev.splice(0, 3));
      if (fresh.length) queue.push(fresh.shift());
    }
    const play = profile.mode === 'play';
    const session = { reviewed: 0, xp: 0, badges: [], streak: 0 };
    let current = null;
    let revealed = false;
    let busy = false;

    const onKey = (e) => {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (e.target && e.target.tagName === 'INPUT') {
        if (e.key === 'Enter' && !revealed) { e.preventDefault(); reveal(); }
        return;
      }
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); }
      else if (revealed && ['1', '2', '3', '4'].includes(e.key)) { e.preventDefault(); grade(GRADES[Number(e.key) - 1]); }
    };
    document.addEventListener('keydown', onKey);

    let input = null;
    let answerBox = null;

    function next() {
      current = queue.shift();
      revealed = false;
      if (!current) { finish(); return; }
      if (!byId.has(current.wordId)) { next(); return; }
      drawCard();
    }

    function drawCard() {
      const w = byId.get(current.wordId);
      const help = profile.arabicHelp;
      const isRecall = current.dir === 'recall';
      let promptLabel; let prompt; let accepted; let acceptLang;
      if (!isRecall) {
        promptLabel = t('review.dir.recog');
        prompt = h('div', { class: 'row center' }, h('p', { class: 'flash-word' }, en(w.headword)), sayBtn(w.headword));
        accepted = help === 'off' ? null : [w.ar, ...w.arAlt];
        acceptLang = 'ar';
      } else {
        promptLabel = help === 'off' ? t('review.dir.recallSense') : t('review.dir.recall');
        prompt = h('p', { class: 'flash-word' }, help === 'off' ? en(w.sense) : ar(w.ar));
        accepted = [w.headword, ...w.enAlt];
        acceptLang = 'en';
      }
      input = accepted ? h('input', {
        type: 'text', id: 'r-answer', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
        lang: acceptLang, dir: acceptLang === 'ar' ? 'rtl' : 'ltr',
      }) : null;
      answerBox = h('div', { class: 'answer', 'aria-live': 'polite' });
      const left = queue.length;

      setChildren(root, 
        h('div', { class: 'row space' },
          h('p', { class: 'hint' }, t('review.progress', { i: session.reviewed + 1, left })),
          play && session.xp ? h('p', { class: 'xp-pill' }, `+${session.xp} XP`) : null,
        ),
        h('section', { class: 'card flash' },
          h('div', { class: 'row' },
            current.isNew ? h('span', { class: 'badge' }, t('review.newTag')) : null,
            isRecall ? h('span', { class: 'badge muted' }, t('review.recallTag')) : null,
            h('span', { class: 'hint' }, en(w.pos)),
          ),
          h('h1', { class: 'flash-label' }, promptLabel),
          prompt,
          input ? h('div', { class: 'field' }, h('label', { for: 'r-answer' }, t('review.typeLabel')), input) : null,
          h('button', { type: 'button', class: 'btn primary block', id: 'r-show', onclick: reveal }, t('review.show')),
          answerBox,
        ),
        h('button', { type: 'button', class: 'btn ghost', onclick: finish }, t('review.quit')),
      );
      const h1 = root.querySelector('h1');
      if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    }

    function reveal() {
      if (revealed || !current) return;
      revealed = true;
      const w = byId.get(current.wordId);
      const help = profile.arabicHelp;
      const isRecall = current.dir === 'recall';
      const showBtn = root.querySelector('#r-show');
      if (showBtn) showBtn.remove();

      let verdict = null;
      if (input && input.value.trim()) {
        const accepted = isRecall ? [w.headword, ...w.enAlt] : [w.ar, ...w.arAlt];
        const okAns = isAccepted(input.value, accepted, isRecall ? 'en' : 'ar');
        verdict = h('p', { class: okAns ? 'ok' : 'note' }, okAns ? t('review.correct') : t('review.wrong'));
        input.readOnly = true;
      }

      const arabicHidden = (text) => {
        const btn = h('button', { type: 'button', class: 'btn small ghost' }, t('review.showArabic'));
        btn.addEventListener('click', () => btn.replaceWith(ar(text, { class: 'ar-reveal' })));
        return btn;
      };
      const meaning = help === 'full' ? ar(w.ar, { class: 'meaning' })
        : help === 'some' ? arabicHidden(w.ar) : null;
      const alts = isRecall ? w.enAlt : (help === 'full' ? w.arAlt : []);
      const exampleAr = help === 'full' ? ar(w.exampleAr, { class: 'example-ar' })
        : help === 'some' && w.exampleAr ? arabicHidden(w.exampleAr) : null;

      const prev = previewIntervals(current.card);
      const label = (g) => {
        const v = prev[g];
        return v.days !== undefined ? t('time.day', { n: v.days }) : t('time.min', { n: Math.max(1, v.minutes) });
      };

      setChildren(answerBox, 
        verdict,
        h('div', { class: 'row' }, h('p', { class: 'answer-word' }, en(w.headword), ' ', h('span', { class: 'hint' }, en(w.pron.ipa))), sayBtn(w.headword)),
        h('p', null, en(w.sense, { class: 'sense' })),
        meaning ? h('p', null, meaning) : null,
        alts.length ? h('p', { class: 'hint' }, `${t('review.accepted')}: `, isRecall ? en(alts.join(', ')) : ar(alts.join('، '))) : null,
        help !== 'off' && w.pron.cueAr ? h('p', { class: 'hint' }, `🗣️ ${t('review.pron')}: `, ar(w.pron.cueAr)) : null,
        w.pron.tip ? h('p', { class: 'hint' }, en(`💡 ${w.pron.tip}`)) : null,
        w.example ? h('div', { class: 'example' },
          h('p', { class: 'label' }, t('review.example')),
          h('div', { class: 'row' }, en(w.example), sayBtn(w.example)),
          exampleAr) : null,
        h('p', { class: 'label', id: 'rate-label' }, t('review.rate')),
        h('div', { class: 'grades', role: 'group', 'aria-labelledby': 'rate-label' },
          GRADES.map((g, i) => h('button', {
            type: 'button', class: `btn grade grade-${g}`, onclick: () => grade(g),
            'aria-keyshortcuts': String(i + 1),
          }, h('span', null, t(`grade.${g}`)), h('span', { class: 'grade-when' }, label(g)))),
        ),
      );
      const first = answerBox.querySelector('.grade-good');
      if (first) first.focus({ preventScroll: true });
    }

    async function grade(g) {
      if (!revealed || busy || !current) return;
      busy = true;
      try {
        const res = await gradeCard(profile.id, current, g);
        session.reviewed += 1;
        session.xp += res.fun.xpGain;
        session.streak = res.fun.streak;
        session.badges.push(...res.fun.badges);
        // Learning cards come back in this session if due within the learn-ahead window.
        if (res.card.state === 'learning' || res.card.state === 'relearning') {
          if (res.card.dueAt <= Date.now() + LEARN_AHEAD_MIN * 60000) {
            queue.splice(Math.min(3, queue.length), 0, { wordId: current.wordId, dir: current.dir, card: res.card, isNew: false });
          }
        }
        if (play) await celebrateResult(res.fun);
        next();
      } catch (err) {
        console.error(err);
        toast(t('err.generic'));
      } finally { busy = false; }
    }

    async function finish() {
      document.removeEventListener('keydown', onKey);
      queue.length = 0;
      current = null;
      if (session.reviewed > 0) {
        try {
          const fun = await completeSession(profile.id);
          session.xp += fun.xpGain;
          session.streak = fun.streak;
          session.badges.push(...fun.badges);
          if (play) await celebrateResult(fun);
        } catch { /* the cards are already saved */ }
      }
      setChildren(root, 
        h('h1', null, play ? t('review.doneTitle') : t('review.doneTitleNormal')),
        card(
          h('p', null, t('review.doneCards', { n: session.reviewed })),
          play && session.xp ? h('p', { class: 'xp-pill big' }, t('review.doneXp', { xp: session.xp })) : null,
          play && session.streak ? h('p', null, t('review.doneStreak', { n: session.streak })) : null,
          play && session.badges.length ? h('p', null, session.badges.map((id) => `🏅 ${t(`badge.${id}.name`)}`).join(' · ')) : null,
          play ? null : h('p', { class: 'note' }, t('review.doneNormal')),
        ),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary', onclick: showStart }, t('review.more')),
          h('button', { type: 'button', class: 'btn ghost', onclick: () => ctx.go('home') }, t('review.home')),
        ),
      );
    }

    next();
  }

  await showStart();
  return root;
}

/** Celebrations, play mode only. Badges get a toast; level-ups and streak milestones a dialog. */
export async function celebrateResult(fun) {
  for (const id of fun.badges) toast(t('celebrate.badge', { name: t(`badge.${id}.name`) }));
  if (fun.levelUp) await celebrate({ icon: '🚀', title: t('celebrate.level', { n: fun.levelUp.to }), body: t('celebrate.levelBody') });
  if (fun.streakMilestone) await celebrate({ icon: '🔥', title: t('celebrate.streak', { n: fun.streakMilestone }), body: t('celebrate.streakBody') });
}

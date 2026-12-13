// Home screen. Adults/guests: fun panel (play mode only), daily review tile, what's coming.
// Children get a friendly placeholder until the kids' track (Batch 5).
import { h, card, toast, downloadBlob, tNodes } from '../ui.js';
import { t, getLang } from '../i18n.js';

const getLangTitle = (o) => (getLang() === 'ar' && o.ar ? o.ar : o.en);
import { displayName } from '../profiles.js';
import { exportProfile } from '../backup.js';
import { funSummary } from '../gamify.js';
import { BADGES } from '../rules.js';
import { loadDeck } from '../content.js';
import { loadCards } from '../review.js';
import { buildQueue } from '../srs.js';
import { LESSON_INDEX, loadLesson } from '../content.js';
import { getProgress } from '../lessons.js';
import { getPlacement } from '../placement-store.js';
import { kidsHome } from './kids.js';
import { effectiveLevel } from '../placement.js';

export async function home(ctx) {
  const p = ctx.profile;
  if (p.kind === 'child') return kidsHome(ctx);

  const sum = await funSummary(p.id);
  let counts = null;
  try {
    const deck = await loadDeck();
    const cards = await loadCards(p.id);
    counts = buildQueue(deck, cards, Math.max(0, p.dailyNew - sum.today.newIntroduced)).counts;
  } catch { /* content not downloaded yet; the review screen explains */ }

  const soon = (icon, text) => h('li', null,
    h('span', { 'aria-hidden': 'true' }, icon), ' ', text, ' ',
    h('span', { class: 'badge muted' }, t('home.soon')),
  );

  // First unfinished unit (A1 for now; placement will pick the level in Batch 4).
  let lessonTile = null;
  try {
    for (const u of LESSON_INDEX.A1) {
      const les = await loadLesson(u.id);
      const prog = await getProgress(p.id, u.id);
      const done = les.sections.filter((s) => prog.sections[s.id] && prog.sections[s.id].done).length;
      if (prog.completedAt && u !== LESSON_INDEX.A1[LESSON_INDEX.A1.length - 1]) continue;
      lessonTile = card(
        h('h2', null, `📘 ${t('home.lesson.title')}`),
        h('p', null, h('strong', null, `${les.level} · ${t('learn.unitN', { n: les.unit })}: `), getLangTitle(les.title)),
        h('progress', { max: les.sections.length, value: done, 'aria-hidden': 'true' }),
        h('p', { class: 'hint' }, prog.completedAt ? t('lesson.completed') : t('learn.progress', { done, total: les.sections.length })),
        h('a', { class: `btn ${done ? 'ghost' : 'primary'} block`, href: `#/lesson?u=${u.id}` },
          done ? t('home.lesson.open') : t('home.lesson.start')),
      );
      break;
    }
  } catch { /* lesson not downloaded yet; Learn tab explains */ }

  const pl = await getPlacement(p.id);
  const placementTile = pl
    ? card(h('h2', null, `🧭 ${t('pl.home.title')}`),
      h('p', null, t('pl.home.level', { lvl: effectiveLevel(pl) }), ' ', h('span', { class: 'badge muted' }, t('pl.provisionalTag'))),
      h('a', { href: '#/placement?view=result' }, t('pl.home.see')))
    : card(h('h2', null, `🧭 ${t('pl.home.title')}`), h('p', null, t('pl.home.none')),
      h('a', { class: 'btn primary block', href: '#/placement' }, t('pl.home.start')));

  const due = counts ? counts.review + counts.learning : 0;
  const reviewTile = card(
    h('h2', null, `🔁 ${t('home.review.title')}`),
    counts && (due || counts.fresh)
      ? [
        h('p', null, t('home.review.counts', { due, fresh: counts.fresh })),
        h('a', { class: 'btn primary block big', href: '#/review' }, `▶️ ${t('home.review.start')}`),
      ]
      : [
        h('p', { class: 'ok' }, t('home.review.done')),
        h('a', { class: 'btn ghost', href: '#/review' }, t('nav.review')),
      ],
  );

  return h('div', { class: 'stack' },
    h('div', { class: 'greeting' },
      h('span', { class: 'big-avatar', 'aria-hidden': 'true' }, p.avatar),
      h('div', null,
        h('h1', null, tNodes('home.hello', { name: h('bdi', null, displayName(p)) })),
        h('p', { class: 'lead' }, t('home.sub')),
      ),
    ),
    p.mode === 'play' ? funPanel(sum) : null,
    pl ? lessonTile : placementTile,
    pl ? null : lessonTile,
    reviewTile,
    pl ? placementTile : null,
    card(
      h('h2', null, t('home.nextTitle')),
      h('ul', { class: 'checklist' },
        soon('🧸', t('home.next.kids')),
        soon('👨‍👩‍👦', t('home.next.challenges')),
      ),
    ),
    card(
      h('p', null, t('home.backupNudge')),
      h('button', {
        type: 'button', class: 'btn ghost',
        onclick: async () => {
          const { blob, filename } = await exportProfile(p.id);
          downloadBlob(blob, filename);
          toast(t('settings.exported'));
        },
      }, `💾 ${t('home.backupBtn')}`),
    ),
  );
}

function funPanel(sum) {
  const { progress, streak, today } = sum;
  const pct = Math.round((progress.into / progress.needed) * 100);
  let streakMsg;
  if (today.xp > 0) streakMsg = t('fun.streak.today');
  else if (streak.alive && streak.missedYesterday) streakMsg = t('fun.streak.grace');
  else if (streak.alive) streakMsg = t('fun.streak.keep');
  else if (sum.hadActivity) streakMsg = t('fun.streak.welcomeBack');
  else streakMsg = t('fun.streak.zero');

  return h('section', { class: 'card fun' },
    h('div', { class: 'fun-row' },
      h('div', { class: 'fun-stat' },
        h('span', { class: 'fun-big' }, `🏆 ${t('fun.level', { n: progress.level })}`),
        h('progress', { max: progress.needed, value: progress.into, 'aria-label': `${pct}%` }),
        h('span', { class: 'hint' }, t('fun.xp', { xp: sum.totals.xp, toNext: progress.toNext, next: progress.level + 1 })),
      ),
      h('div', { class: 'fun-stat streak' },
        h('span', { class: 'fun-big' }, `🔥 ${streak.current}`),
        h('span', { class: 'hint' }, t('fun.streak', { n: streak.current })),
      ),
    ),
    h('p', { class: 'streak-msg' }, streakMsg),
    h('div', { class: 'row space' },
      h('span', { class: 'hint' },
        today.xp ? `${t('fun.todayXp', { xp: today.xp })} · ` : '',
        t('fun.streak.best', { n: streak.best })),
      h('a', { href: '#/badges', class: 'btn small ghost' }, `🏅 ${t('fun.badges', { n: sum.badges.size, total: BADGES.length })}`),
    ),
  );
}

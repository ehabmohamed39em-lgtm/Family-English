// Fun-layer screens: badge collection and the rules page.
import { h, card } from '../ui.js';
import { t, fmtDate } from '../i18n.js';
import { funSummary } from '../gamify.js';
import { BADGES, XP, STREAK_MILESTONES } from '../rules.js';

export async function badges(ctx) {
  const p = ctx.profile;
  if (p.mode !== 'play' || p.kind === 'child') {
    return h('div', { class: 'stack' }, h('h1', null, t('badges.title')), card(h('p', null, t('badges.normalMode'))));
  }
  const sum = await funSummary(p.id);
  return h('div', { class: 'stack' },
    h('h1', null, t('badges.title')),
    h('p', { class: 'lead' }, t('fun.badges', { n: sum.badges.size, total: BADGES.length })),
    h('ul', { class: 'badge-grid', role: 'list' },
      BADGES.map((b) => {
        const at = sum.badges.get(b.id);
        return h('li', { class: `badge-card${at ? ' earned' : ''}` },
          h('span', { class: 'badge-icon', 'aria-hidden': 'true' }, at ? b.icon : '🔒'),
          h('strong', null, t(`badge.${b.id}.name`)),
          h('span', { class: 'hint' }, t(`badge.${b.id}.desc`)),
          h('span', { class: at ? 'ok small' : 'hint' },
            at ? t('badges.earned', { date: fmtDate(at) }) : b.soon ? t('badges.soon') : t('badges.locked')),
        );
      }),
    ),
    h('a', { class: 'btn ghost', href: '#/rules' }, `📏 ${t('links.rules')}`),
  );
}

export function rules() {
  const xpKeys = ['review', 'sessionComplete', 'lesson', 'practice', 'listening', 'speaking', 'writing', 'examDrill', 'placement', 'verbsDrill'];
  return h('div', { class: 'stack' },
    h('h1', null, t('rules.title')),
    h('p', { class: 'lead' }, t('rules.same')),
    card(h('h2', null, t('rules.xpTitle')),
      h('ul', { class: 'steps' }, xpKeys.map((k) => h('li', null, t(`rules.xp.${k}`, { n: XP[k] }))))),
    card(h('h2', null, t('rules.levelsTitle')), h('p', null, t('rules.levels'))),
    card(h('h2', null, t('rules.streakTitle')), h('p', null, t('rules.streak')),
      h('p', { class: 'hint' }, STREAK_MILESTONES.map((m) => `🔥 ${m}`).join(' · '))),
    card(h('h2', null, t('rules.srsTitle')),
      h('ul', { class: 'steps' }, ['rules.srs1', 'rules.srs2', 'rules.srs3'].map((k) => h('li', null, t(k))))),
    card(h('h2', null, t('rules.modeTitle')), h('p', null, t('rules.mode'))),
  );
}

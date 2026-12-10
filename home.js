// Home screen. Adults/guests see what's ready and what's coming; children get a friendly placeholder.
import { h, card, toast, downloadBlob, tNodes } from '../ui.js';
import { t } from '../i18n.js';
import { displayName } from '../profiles.js';
import { exportProfile } from '../backup.js';

export function home(ctx) {
  const p = ctx.profile;
  if (p.kind === 'child') return kidsHome(ctx);

  const item = (icon, text) => h('li', null, h('span', { 'aria-hidden': 'true' }, icon), ' ', text);
  const soon = (icon, text) => h('li', null,
    h('span', { 'aria-hidden': 'true' }, icon), ' ', text, ' ',
    h('span', { class: 'badge muted' }, t('home.soon')),
  );

  return h('div', { class: 'stack' },
    h('div', { class: 'greeting' },
      h('span', { class: 'big-avatar', 'aria-hidden': 'true' }, p.avatar),
      h('div', null,
        h('h1', null, tNodes('home.hello', { name: h('bdi', null, displayName(p)) })),
        h('p', { class: 'lead' }, t('home.sub')),
      ),
    ),
    card(
      h('h2', null, t('home.readyTitle')),
      h('ul', { class: 'checklist' },
        item('✅', t('home.ready.profiles')),
        item('✅', t('home.ready.offline')),
        item('✅', t('home.ready.backup')),
      ),
    ),
    card(
      h('h2', null, t('home.nextTitle')),
      h('ul', { class: 'checklist' },
        soon('🔁', t('home.next.review')),
        soon('📘', t('home.next.lesson')),
        soon('🧭', t('home.next.placement')),
        soon('🧸', t('home.next.kids')),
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

function kidsHome(ctx) {
  const p = ctx.profile;
  return h('div', { class: 'stack kids' },
    h('div', { class: 'kids-hero' },
      h('span', { class: 'kids-avatar', 'aria-hidden': 'true' }, p.avatar),
      h('h1', null, t('kids.hello')),
      h('p', { class: 'lead' }, t('kids.soon')),
      h('div', { class: 'kids-stickers', 'aria-hidden': 'true' }, '🍎 🐱 🚗 ⭐ 🎈'),
    ),
    h('button', { type: 'button', class: 'btn ghost block', onclick: () => ctx.go('who') }, `🔑 ${t('kids.parent')}`),
  );
}

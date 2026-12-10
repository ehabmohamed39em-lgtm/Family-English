// Welcome, profile picker ("Who's learning?"), and new-profile form.
import { h, toast, card } from '../ui.js';
import { t, getLang, setLang } from '../i18n.js';
import { prefs } from '../prefs.js';
import {
  AVATARS, AGE_RANGES, NICK_MAX, createProfile, setActiveProfile, displayName,
} from '../profiles.js';

export function welcome(ctx) {
  const langBtn = (code) => h('button', {
    type: 'button',
    class: `btn ${getLang() === code ? 'primary' : 'ghost'}`,
    'aria-pressed': String(getLang() === code),
    lang: code,
    onclick: () => ctx.setUiLang(code),
  }, t(`lang.${code}`));

  return h('div', { class: 'stack' },
    card(
      h('div', { class: 'hero' },
        h('img', { src: 'icons/icon-192.png', alt: '', width: 72, height: 72 }),
        h('h1', null, t('welcome.title')),
        h('p', { class: 'lead' }, t('app.tagline')),
      ),
      h('p', null, t('welcome.body')),
      h('p', { class: 'label' }, t('welcome.chooseLang')),
      h('div', { class: 'row' }, langBtn('ar'), langBtn('en')),
    ),
    h('button', { type: 'button', class: 'btn primary block big', onclick: () => ctx.go('new', { kind: 'adult' }) }, t('welcome.start')),
    h('button', { type: 'button', class: 'btn ghost block', onclick: () => ctx.go('import') }, t('welcome.restore')),
  );
}

export function who(ctx) {
  const hasGuest = ctx.profiles.some((p) => p.kind === 'guest');
  const pick = (p) => {
    setActiveProfile(p.id);
    prefs.uiLang = p.uiLang;
    setLang(p.uiLang);
    ctx.go('home');
  };
  return h('div', { class: 'stack' },
    h('h1', null, t('who.title')),
    h('ul', { class: 'profile-grid', role: 'list' },
      ctx.profiles.map((p) => h('li', null,
        h('button', {
          type: 'button',
          class: `profile-tile${ctx.profile && ctx.profile.id === p.id ? ' current' : ''}`,
          onclick: () => pick(p),
        },
        h('span', { class: 'tile-avatar', 'aria-hidden': 'true' }, p.avatar),
        h('bdi', { class: 'tile-name' }, p.kind === 'child' ? t('kid.name') : displayName(p)),
        h('span', { class: 'tile-kind' }, t(`kind.${p.kind}`)),
        ctx.profile && ctx.profile.id === p.id ? h('span', { class: 'badge' }, t('who.current')) : null,
        ),
      )),
    ),
    h('div', { class: 'stack tight' },
      h('button', { type: 'button', class: 'btn ghost block', onclick: () => ctx.go('new', { kind: 'adult' }) }, `➕ ${t('who.addAdult')}`),
      h('button', { type: 'button', class: 'btn ghost block', onclick: () => ctx.go('new', { kind: 'child' }) }, `🧸 ${t('who.addChild')}`),
      hasGuest ? null : h('button', { type: 'button', class: 'btn ghost block', onclick: () => ctx.go('new', { kind: 'guest' }) }, `🧳 ${t('who.addGuest')}`),
    ),
    h('p', { class: 'note' }, t('who.note')),
  );
}

export function newProfile(ctx) {
  const kind = ['adult', 'child', 'guest'].includes(ctx.params.get('kind')) ? ctx.params.get('kind') : 'adult';
  const errorBox = h('p', { class: 'error', role: 'alert' });
  const defaultAvatar = kind === 'child' ? '🦁' : kind === 'guest' ? '🌟' : '☕';

  const nickname = kind === 'adult'
    ? h('input', {
      id: 'nickname', name: 'nickname', type: 'text', maxlength: NICK_MAX, required: true,
      autocomplete: 'off', dir: 'auto', 'aria-describedby': 'nickname-hint',
    })
    : null;

  const avatarGroup = h('fieldset', { class: 'avatar-picker' },
    h('legend', null, t('new.avatar')),
    AVATARS.map((a, i) => h('label', { class: 'avatar-option' },
      h('input', { type: 'radio', name: 'avatar', value: a, checked: a === defaultAvatar, id: `av-${i}` }),
      h('span', { 'aria-hidden': 'true' }, a),
      h('span', { class: 'sr-only' }, a),
    )),
  );

  const ageSelect = kind === 'child'
    ? h('select', { id: 'age', name: 'age', 'aria-describedby': 'age-hint' },
      h('option', { value: '' }, t('new.ageNone')),
      AGE_RANGES.map((r) => h('option', { value: r }, r)),
    )
    : null;

  const langSelect = h('select', { id: 'uilang', name: 'uilang' },
    h('option', { value: 'ar', selected: getLang() === 'ar' }, t('lang.ar')),
    h('option', { value: 'en', selected: getLang() === 'en' }, t('lang.en')),
  );

  const form = h('form', { class: 'stack', novalidate: true },
    nickname ? h('div', { class: 'field' },
      h('label', { for: 'nickname' }, t('new.nickname')),
      nickname,
      h('p', { class: 'hint', id: 'nickname-hint' }, t('new.nicknameHint')),
    ) : null,
    avatarGroup,
    ageSelect ? h('div', { class: 'field' },
      h('label', { for: 'age' }, t('new.ageRange')),
      ageSelect,
      h('p', { class: 'hint', id: 'age-hint' }, t('new.ageHint')),
    ) : null,
    h('div', { class: 'field' }, h('label', { for: 'uilang' }, t('new.uiLang')), langSelect),
    kind === 'child' ? h('p', { class: 'note' }, t('new.childNote')) : null,
    kind === 'guest' ? h('p', { class: 'note' }, t('new.guestNote')) : null,
    errorBox,
    h('div', { class: 'row' },
      h('button', { type: 'submit', class: 'btn primary' }, t('new.create')),
      h('button', {
        type: 'button', class: 'btn ghost',
        onclick: () => ctx.go(ctx.profiles.length ? 'who' : 'welcome'),
      }, t('common.cancel')),
    ),
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.textContent = '';
    const avatar = form.querySelector('input[name="avatar"]:checked')?.value;
    try {
      const p = await createProfile({
        kind,
        nickname: nickname ? nickname.value : '',
        avatar,
        ageRange: ageSelect ? ageSelect.value : null,
        uiLang: langSelect.value,
      });
      setActiveProfile(p.id);
      prefs.uiLang = p.uiLang;
      toast(t('new.created'));
      ctx.go('home');
    } catch (err) {
      errorBox.textContent = err.message === 'nickname-required' ? t('err.nickname') : t('err.generic');
      if (nickname) nickname.focus();
    }
  });

  return h('div', { class: 'stack' },
    h('h1', null, t(`new.title.${kind}`)),
    card(form),
  );
}

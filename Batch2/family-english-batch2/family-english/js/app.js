// App entry: boot, hash router, top bar, bottom navigation, banners.
import { openDB } from './db.js';
import { prefs } from './prefs.js';
import { setLang, getLang, t } from './i18n.js';
import { h } from './ui.js';
import { listProfiles, getActiveProfile, updateProfile, displayName } from './profiles.js';
import { initPWA, onPwaChange, pwa, applyUpdate } from './pwa.js';
import * as profileViews from './views/profiles.js';
import * as homeViews from './views/home.js';
import * as settingsViews from './views/settings.js';
import * as deviceViews from './views/device.js';
import * as reviewViews from './views/review.js';
import * as funViews from './views/fun.js';

const ROUTES = {
  welcome: profileViews.welcome,
  who: profileViews.who,
  new: profileViews.newProfile,
  home: homeViews.home,
  settings: settingsViews.settings,
  import: settingsViews.importView,
  offline: deviceViews.offline,
  install: deviceViews.install,
  about: deviceViews.about,
  review: reviewViews.review,
  badges: funViews.badges,
  rules: funViews.rules,
};
// Screens that work with no profiles at all.
const NO_PROFILE_OK = new Set(['welcome', 'new', 'import', 'offline', 'install', 'about']);
// Screens that work with profiles but none selected.
const NO_ACTIVE_OK = new Set([...NO_PROFILE_OK, 'who']);

const ctx = {
  profiles: [],
  profile: null,
  storageOk: true,
  go,
  rerender: () => render(false),
  setUiLang,
};

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [name, qs] = raw.split('?');
  return { name: name || 'home', params: new URLSearchParams(qs || '') };
}

function go(name, params) {
  const qs = params ? `?${new URLSearchParams(params)}` : '';
  const target = `#/${name}${qs}`;
  if (location.hash === target) render(true);
  else location.hash = target;
}

async function setUiLang(lang) {
  prefs.uiLang = lang;
  if (ctx.profile) ctx.profile = await updateProfile(ctx.profile.id, { uiLang: lang });
  setLang(lang);
  await render(false);
}

let renderSeq = 0;
async function render(moveFocus) {
  const seq = ++renderSeq;
  let { name, params } = parseHash();
  if (ctx.storageOk) {
    try {
      ctx.profiles = await listProfiles();
      ctx.profile = await getActiveProfile();
    } catch { ctx.storageOk = false; }
  }
  setLang(ctx.profile ? ctx.profile.uiLang : prefs.uiLang);

  if (!ROUTES[name]) name = 'home';
  if (ctx.storageOk && ctx.profiles.length === 0 && !NO_PROFILE_OK.has(name)) name = 'welcome';
  else if (ctx.storageOk && !ctx.profile && !NO_ACTIVE_OK.has(name)) name = 'who';

  let view;
  try {
    view = ctx.storageOk || NO_PROFILE_OK.has(name)
      ? await ROUTES[name]({ ...ctx, params })
      : storageError();
  } catch (err) {
    console.error(err);
    view = h('section', { class: 'card', role: 'alert' }, h('p', null, t('err.generic')));
  }
  if (seq !== renderSeq) return; // a newer render started

  renderChrome(name);
  const main = document.getElementById('main');
  main.replaceChildren(ctx.storageOk ? view : h('div', null, storageError(), view));
  if (moveFocus) {
    window.scrollTo(0, 0);
    const heading = main.querySelector('h1');
    if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true }); }
  }
}

function storageError() {
  return h('section', { class: 'card warn', role: 'alert' }, h('p', null, t('err.storage')));
}

function renderChrome(route) {
  document.getElementById('skip-link').textContent = t('nav.skip');

  // Top bar
  const top = document.getElementById('topbar');
  const p = ctx.profile;
  top.replaceChildren(
    h('a', { class: 'brand', href: '#/home' },
      h('img', { src: 'icons/icon-192.png', alt: '', width: 32, height: 32 }),
      h('span', null, t('app.name')),
    ),
    h('div', { class: 'topbar-actions' },
      h('button', {
        type: 'button', class: 'btn small ghost lang-toggle',
        lang: getLang() === 'ar' ? 'en' : 'ar',
        'aria-label': t('lang.toggleAria'),
        onclick: () => setUiLang(getLang() === 'ar' ? 'en' : 'ar'),
      }, t('lang.other')),
      p ? h('a', { class: 'chip', href: '#/who', 'aria-label': `${t('nav.profiles')}: ${displayName(p)}` },
        h('span', { class: 'chip-avatar', 'aria-hidden': 'true' }, p.avatar),
        h('bdi', { class: 'chip-name' }, p.kind === 'child' ? t('kid.name') : displayName(p)),
      ) : null,
    ),
  );

  // Banners: offline + update ready
  const banner = document.getElementById('banner');
  const items = [];
  if (!navigator.onLine) items.push(h('div', { class: 'banner info', role: 'status' }, t('status.offline')));
  if (pwa.updateReady) {
    items.push(h('div', { class: 'banner update', role: 'status' },
      h('span', null, t('update.ready')),
      h('button', { type: 'button', class: 'btn small primary', onclick: () => applyUpdate() }, t('update.apply')),
    ));
  }
  banner.replaceChildren(...items);

  // Bottom navigation
  const nav = document.getElementById('bottomnav');
  nav.setAttribute('aria-label', t('nav.main'));
  if (!p) { nav.replaceChildren(); nav.hidden = true; return; }
  nav.hidden = false;
  const link = (href, icon, label, routes) => h('a', {
    href, class: 'navlink', 'aria-current': routes.includes(route) ? 'page' : null,
    // Tapping the tab you're already on restarts that screen (e.g. leaves a finished session).
    onclick: (e) => { if (location.hash === href) { e.preventDefault(); render(true); } },
  }, h('span', { class: 'navicon', 'aria-hidden': 'true' }, icon), h('span', null, label));
  const links = p.kind === 'child'
    ? [
      link('#/home', '🏠', t('nav.home'), ['home']),
      link('#/settings', '🔑', t('nav.grownups'), ['settings', 'who', 'new', 'import', 'offline', 'install', 'about']),
    ]
    : [
      link('#/home', '🏠', t('nav.home'), ['home', 'badges']),
      link('#/review', '🔁', t('nav.review'), ['review']),
      link('#/who', '👥', t('nav.profiles'), ['who', 'new']),
      link('#/settings', '⚙️', t('nav.settings'), ['settings', 'import', 'offline', 'install', 'about', 'rules']),
    ];
  nav.replaceChildren(...links);
}

async function boot() {
  setLang(prefs.uiLang);
  try { await openDB(); } catch { ctx.storageOk = false; }
  addEventListener('hashchange', () => render(true));
  addEventListener('online', () => render(false));
  addEventListener('offline', () => render(false));
  onPwaChange(() => renderChrome(parseHash().name));
  await render(false);
  initPWA();
}

boot();

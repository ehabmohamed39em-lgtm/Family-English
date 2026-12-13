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
import * as lessonViews from './views/lesson.js';
import * as placementViews from './views/placement.js';
import * as kidsViews from './views/kids.js';
import * as libViews from './views/library.js';
import { holdButton } from './ui.js';
import { releaseRecordings, stopSpeaking } from './audio.js';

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
  learn: lessonViews.learn,
  lesson: lessonViews.lesson,
  voice: deviceViews.voice,
  placement: placementViews.placement,
  play: kidsViews.play,
  stickers: kidsViews.stickers,
  guide: kidsViews.guide,
  dict: libViews.dict,
  word: libViews.word,
  reports: libViews.reports,
  verbs: libViews.verbs,
  map: libViews.coursemap,
  grammar: libViews.grammar,
  topic: libViews.topic,
  phrasal: libViews.phrasal,
};
// Grown-up screens a child profile reaches only after the press-and-hold check.
const CHILD_GATED = new Set(['settings', 'who', 'new', 'import', 'offline', 'install', 'about', 'voice', 'guide', 'rules', 'badges', 'reports', 'dict', 'word', 'verbs', 'map', 'grammar', 'topic', 'phrasal']);
let grownUpUntil = 0;
const GROWN_UP_MINUTES = 10;
// Screens that work with no profiles at all.
const NO_PROFILE_OK = new Set(['welcome', 'new', 'import', 'offline', 'install', 'about', 'voice', 'guide']);
// Screens that work with profiles but none selected.
const NO_ACTIVE_OK = new Set([...NO_PROFILE_OK, 'who']);

const ctx = {
  profiles: [],
  profile: null,
  storageOk: true,
  go,
  rerender: () => render(false),
  grownUpOk: () => { grownUpUntil = Date.now() + GROWN_UP_MINUTES * 60000; },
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
  // Leaving a screen: stop any voice and forget any recordings (they are never saved).
  stopSpeaking();
  releaseRecordings();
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

  // Child profile + grown-up screen → press-and-hold first (a speed bump for little fingers, not a lock).
  const gated = ctx.profile && ctx.profile.kind === 'child' && CHILD_GATED.has(name) && Date.now() > grownUpUntil;

  let view;
  try {
    if (gated) view = gateView();
    else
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

function gateView() {
  return h('div', { class: 'stack kids' },
    h('div', { class: 'kids-hero small' },
      h('span', { class: 'kids-avatar', 'aria-hidden': 'true' }, '🔑'),
      h('h1', null, t('gate.title')),
      h('p', null, t('gate.body'))),
    holdButton({ label: t('gate.hold'), onDone: () => { ctx.grownUpOk(); render(true); } }),
    h('a', { class: 'btn primary block big', href: '#/home' }, `🏠 ${t('gate.back')}`),
  );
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
      link('#/home', '🏠', t('nav.home'), ['home', 'play']),
      link('#/stickers', '🌟', t('nav.stickers'), ['stickers']),
      link('#/settings', '🔑', t('nav.grownups'), ['settings', 'who', 'new', 'import', 'offline', 'install', 'about', 'voice', 'guide', 'rules', 'badges']),
    ]
    : [
      link('#/home', '🏠', t('nav.home'), ['home', 'badges']),
      link('#/learn', '📘', t('nav.learn'), ['learn', 'lesson', 'placement', 'dict', 'word', 'verbs', 'map', 'grammar', 'topic', 'phrasal']),
      link('#/review', '🔁', t('nav.review'), ['review']),
      link('#/settings', '⚙️', t('nav.settings'), ['settings', 'import', 'offline', 'install', 'about', 'rules', 'who', 'new', 'voice']),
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

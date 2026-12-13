// Kids' corner: home, four games (matching, listen-and-tap, colour hunt, story), sticker book,
// and the teacher guide for parents. No links out, no chat, no ads, no recording, no numbers.
import { h, setChildren, card, celebrate, holdButton } from '../ui.js';
import { t, getLang } from '../i18n.js';
import { loadKidsPack } from '../content.js';
import { dealCards, tapRounds, shuffle } from '../kids.js';
import { finishActivity, getStickers } from '../kids-store.js';
import { pickVoice, speak, stopSpeaking } from '../audio.js';

const en = (text, attrs = {}) => h('span', { lang: 'en', dir: 'ltr', ...attrs }, text);
const ar = (text, attrs = {}) => h('span', { lang: 'ar', dir: 'rtl', ...attrs }, text);
const L = (o) => (o ? (getLang() === 'ar' && o.ar ? o.ar : o.en) : '');
const COLOURS = { red: '#e53935', yellow: '#fdd835', green: '#43a047', blue: '#1e88e5' };

async function getPack() {
  try { return await loadKidsPack(); } catch { return null; }
}
const loadError = () => h('div', { class: 'stack' }, card(h('p', { role: 'alert' }, t('kids.loadError'))));

// ---------------- Kids home ----------------

export async function kidsHome(ctx) {
  const p = ctx.profile;
  const pack = await getPack();
  if (!pack) return loadError();
  const stickers = await getStickers(p.id);
  return h('div', { class: 'stack kids' },
    h('div', { class: 'kids-hero small' },
      h('span', { class: 'kids-avatar', 'aria-hidden': 'true' }, p.avatar),
      h('h1', null, t('kids.hello')),
      h('p', { class: 'lead' }, t('kids.pick')),
    ),
    h('ul', { class: 'kids-grid', role: 'list' }, pack.activities.map((a) => h('li', null,
      h('a', { class: 'kids-tile', href: `#/play?a=${a.id}` },
        h('span', { class: 'kids-tile-icon', 'aria-hidden': 'true' }, a.icon),
        h('span', null, L(a.title)))))),
    h('a', { class: 'kids-tile wide', href: '#/stickers' },
      h('span', { class: 'kids-tile-icon', 'aria-hidden': 'true' }, '🌟'),
      h('span', null, t('kids.stickers')),
      h('span', { class: 'sticker-peek', 'aria-hidden': 'true' },
        pack.stickers.map((s) => (stickers.has(s) ? s : '▫️')).join(' '))),
    h('div', { class: 'gate-inline' },
      holdButton({ label: `🔑 ${t('kids.grownups')}`, onDone: () => { ctx.grownUpOk(); ctx.go('settings'); } })),
  );
}

// ---------------- Sticker book ----------------

export async function stickers(ctx) {
  const pack = await getPack();
  if (!pack) return loadError();
  const owned = await getStickers(ctx.profile.id);
  return h('div', { class: 'stack kids' },
    h('h1', null, `🌟 ${t('kids.stickers')}`),
    owned.size === pack.stickers.length ? h('p', { class: 'ok' }, t('kids.allStickers')) : h('p', { class: 'lead' }, t('kids.stickerHow')),
    h('ul', { class: 'sticker-book', role: 'list' }, pack.stickers.map((s) => h('li', {
      class: owned.has(s) ? 'got' : 'empty',
      'aria-label': owned.has(s) ? s : t('kids.emptySlot'),
    }, owned.has(s) ? s : ''))),
    h('a', { class: 'btn primary block big', href: '#/home' }, `🏠 ${t('kids.home')}`),
  );
}

// ---------------- Games ----------------

export async function play(ctx) {
  const p = ctx.profile;
  const pack = await getPack();
  if (!pack) return loadError();
  const act = pack.activities.find((a) => a.id === ctx.params.get('a'));
  if (!act) { setTimeout(() => ctx.go('home'), 0); return h('div'); }
  const canSpeak = !!(await pickVoice());
  const byId = new Map(pack.words.map((w) => [w.id, w]));
  const root = h('div', { class: 'stack kids' });
  const say = (text) => (canSpeak ? speak(text, { rate: 0.85 }) : Promise.resolve(false));
  const cheer = h('p', { class: 'cheer', role: 'status', 'aria-live': 'polite' });
  const setCheer = (ok) => {
    cheer.textContent = ok ? t('kids.great') : t('kids.tryAgain');
    cheer.className = `cheer ${ok ? 'yay' : 'oops'}`;
    if (ok) say('Great job!');
  };

  async function done() {
    stopSpeaking();
    let res = null;
    try { res = await finishActivity(p.id, pack, act.id); } catch { /* progress is optional for kids */ }
    if (res && res.sticker) await celebrate({ icon: res.sticker, title: t('kids.stickerGot'), body: t('kids.stickerBody') });
    setChildren(root,
      h('div', { class: 'kids-hero' },
        h('span', { class: 'kids-avatar', 'aria-hidden': 'true' }, res && res.sticker ? res.sticker : '🌟'),
        h('h1', null, t('kids.great')),
        res && !res.sticker ? h('p', null, t('kids.allStickers')) : null),
      h('button', { type: 'button', class: 'btn primary block big', onclick: start }, `🔄 ${t('kids.again')}`),
      h('a', { class: 'btn ghost block big', href: '#/stickers' }, `🌟 ${t('kids.stickers')}`),
      h('a', { class: 'btn ghost block big', href: '#/home' }, `🏠 ${t('kids.home')}`),
    );
  }

  const header = () => h('div', { class: 'row space' },
    h('h1', { class: 'kids-title' }, h('span', { 'aria-hidden': 'true' }, `${act.icon} `), L(act.title)),
    h('a', { class: 'btn small ghost', href: '#/home', 'aria-label': t('kids.home') }, '🏠'));

  // ---- Matching cards ----
  function match() {
    const cards = dealCards(pack.words, p.ageRange);
    const open = new Set();
    const matched = new Set();
    let first = null;
    let busy = false;
    const grid = h('div', { class: `memory-grid n${cards.length}` });
    const face = (c) => (c.face === 'word' ? en(byId.get(c.wordId).en, { class: 'card-word' }) : h('span', { class: 'card-pic' }, byId.get(c.wordId).emoji));
    const draw = () => setChildren(grid, cards.map((c, i) => {
      const shown = open.has(c.key) || matched.has(c.key);
      return h('button', {
        type: 'button', class: `memory-card${shown ? ' open' : ''}${matched.has(c.key) ? ' matched' : ''}`,
        'aria-label': shown ? byId.get(c.wordId).en : `${t('kids.card')} ${i + 1}`,
        disabled: matched.has(c.key), 'data-word': c.wordId,
        onclick: () => flip(c),
      }, shown ? face(c) : h('span', { 'aria-hidden': 'true' }, '❓'),
      matched.has(c.key) && c.face === 'picture' ? en(byId.get(c.wordId).en, { class: 'card-label' }) : null);
    }));
    function flip(c) {
      if (busy || open.has(c.key) || matched.has(c.key)) return;
      open.add(c.key);
      if (!first) { first = c; draw(); return; }
      const a = first; first = null;
      if (a.wordId === c.wordId) {
        matched.add(a.key); matched.add(c.key); open.clear();
        draw();
        setCheer(true);
        say(byId.get(c.wordId).en);
        if (matched.size === cards.length) setTimeout(done, 900);
      } else {
        busy = true; draw(); setCheer(false);
        setTimeout(() => { open.clear(); busy = false; draw(); }, 900);
      }
    }
    draw();
    setChildren(root, header(), h('p', { class: 'lead' }, t('kids.match.help')), grid, cheer);
  }

  // ---- Listen and tap ----
  function tap() {
    const rounds = tapRounds(pack.words, p.ageRange);
    let r = 0;
    const next = () => {
      if (r >= rounds.length) { done(); return; }
      const round = rounds[r];
      const target = byId.get(round.target);
      const line = `Tap the ${target.en}!`;
      cheer.textContent = '';
      setChildren(root,
        header(),
        h('div', { class: 'tap-prompt' },
          canSpeak
            ? h('button', { type: 'button', class: 'btn primary big', onclick: () => say(line) }, `🔊 ${t('kids.listen')}`)
            : h('p', { class: 'note' }, t('kids.tap.noVoice')),
          h('p', { class: 'tap-word' }, en(line))),
        h('div', { class: `choice-grid n${round.choices.length}` }, round.choices.map((id) => h('button', {
          type: 'button', class: 'pic-choice', 'aria-label': byId.get(id).en, 'data-word': id,
          onclick: (e) => {
            if (id === round.target) { setCheer(true); r += 1; setTimeout(next, 1000); e.currentTarget.classList.add('right'); }
            else { setCheer(false); e.currentTarget.classList.add('wrong'); }
          },
        }, byId.get(id).emoji))),
        h('p', { class: 'round-dots', 'aria-hidden': 'true' }, rounds.map((_, i) => (i < r ? '⭐' : '⚪')).join(' ')),
        cheer,
      );
      say(line);
    };
    next();
  }

  // ---- Colour hunt ----
  function hunt() {
    const colours = shuffle(pack.colours);
    const allItems = pack.colours.flatMap((c) => c.items.map((it) => ({ ...it, colour: c.id })));
    let ci = 0;
    const next = () => {
      if (ci >= colours.length) { done(); return; }
      const col = colours[ci];
      const items = shuffle(allItems);
      const found = new Set();
      const line = `Find something ${col.en}!`;
      cheer.textContent = '';
      setChildren(root,
        header(),
        h('div', { class: 'tap-prompt' },
          h('span', { class: 'colour-dot', style: `background:${COLOURS[col.id] || '#999'}`, 'aria-hidden': 'true' }),
          h('p', { class: 'tap-word' }, en(line)),
          h('p', null, ar(col.ar)),
          canSpeak ? h('button', { type: 'button', class: 'btn small ghost', onclick: () => say(line), 'aria-label': t('kids.listen') }, '🔊') : null),
        h('div', { class: 'choice-grid n8' }, items.map((it) => h('button', {
          type: 'button', class: 'pic-choice', 'aria-label': it.en, 'data-colour': it.colour,
          onclick: (e) => {
            if (it.colour === col.id) {
              if (found.has(it.emoji)) return;
              found.add(it.emoji);
              e.currentTarget.classList.add('right');
              setCheer(true);
              say(`A ${col.en} ${it.en}!`);
              if (found.size === col.items.length) { ci += 1; setTimeout(next, 1200); }
            } else {
              const el = e.currentTarget;
              setCheer(false); el.classList.add('wrong'); setTimeout(() => el.classList.remove('wrong'), 600);
            }
          },
        }, it.emoji))),
        cheer,
      );
      say(line);
    };
    next();
  }

  // ---- Story ----
  function story() {
    const pages = pack.story.pages;
    let i = 0;
    const showPage = () => {
      const pg = pages[i];
      setChildren(root,
        header(),
        h('section', { class: 'story-page' },
          h('div', { class: 'story-pic', 'aria-hidden': 'true' }, pg.emoji),
          h('p', { class: 'story-text' }, en(pg.en)),
          p.arabicHelp !== 'off' && pg.ar ? h('p', { class: 'story-ar' }, ar(pg.ar)) : null,
          canSpeak ? h('button', { type: 'button', class: 'btn primary', onclick: () => say(pg.en) }, `🔊 ${t('kids.listen')}`) : null),
        h('p', { class: 'round-dots', 'aria-hidden': 'true' }, pages.map((_, k) => (k === i ? '🟢' : '⚪')).join(' ')),
        h('div', { class: 'row space' },
          h('button', { type: 'button', class: 'btn ghost big', disabled: i === 0, onclick: () => { i -= 1; showPage(); } }, t('kids.story.prev')),
          h('button', { type: 'button', class: 'btn primary big', onclick: () => { i += 1; if (i < pages.length) showPage(); else quiz(0); } }, t('kids.story.next'))),
      );
      say(pg.en);
    };
    const quiz = (qi) => {
      const qs = pack.story.questions;
      if (qi >= qs.length) { done(); return; }
      const q = qs[qi];
      cheer.textContent = '';
      setChildren(root,
        header(),
        h('div', { class: 'tap-prompt' },
          h('p', { class: 'tap-word' }, en(q.q)),
          q.qAr && p.arabicHelp !== 'off' ? h('p', null, ar(q.qAr)) : null,
          canSpeak ? h('button', { type: 'button', class: 'btn small ghost', onclick: () => say(q.q), 'aria-label': t('kids.listen') }, '🔊') : null),
        h('div', { class: `choice-grid n${q.options.length}` }, q.options.map((id) => h('button', {
          type: 'button', class: 'pic-choice', 'aria-label': byId.get(id).en, 'data-word': id,
          onclick: (e) => {
            if (id === q.answer) { e.currentTarget.classList.add('right'); setCheer(true); setTimeout(() => quiz(qi + 1), 1000); }
            else { e.currentTarget.classList.add('wrong'); setCheer(false); }
          },
        }, byId.get(id).emoji))),
        cheer,
      );
      say(q.q);
    };
    showPage();
  }

  function start() {
    stopSpeaking();
    cheer.textContent = '';
    ({ match, tap, hunt, story })[act.type]();
  }
  start();
  return root;
}

// ---------------- Teacher guide (for parents) ----------------

export async function guide() {
  const pack = await getPack();
  if (!pack) return loadError();
  const g = pack.guide;
  const phrase = (x) => h('li', null, en(x.en, { class: 'ex-en' }), x.ar ? [' — ', ar(x.ar)] : null);
  return h('div', { class: 'stack guide' },
    h('h1', null, `🧑‍🏫 ${t('guide.title')}`),
    h('p', { class: 'hint' }, L(pack.title)),
    card(h('p', null, L(g.intro))),
    card(h('h2', null, t('guide.words')),
      h('ul', { class: 'guide-words' }, pack.words.map((w) => h('li', null,
        h('span', { 'aria-hidden': 'true' }, `${w.emoji} `), en(w.en, { class: 'ex-en' }), ' — ', ar(w.ar)))),
      h('p', { class: 'hint' }, pack.colours.map((c) => `${c.en} = ${c.ar}`).join(' · '))),
    pack.activities.map((a) => {
      const x = g.activities[a.id];
      if (!x) return null;
      return h('section', { class: 'card' },
        h('h2', null, `${a.icon} ${L(a.title)}`),
        h('p', null, h('strong', null, `${t('guide.goal')}: `), L(x.goal)),
        h('h3', null, t('guide.steps')),
        h('ol', { class: 'steps' }, x.steps.map((s) => h('li', null, L(s)))),
        h('h3', null, t('guide.say')),
        h('ul', { class: 'steps' }, x.say.map(phrase)),
        x.offscreen.en ? h('p', null, h('strong', null, `${t('guide.offscreen')}: `), L(x.offscreen)) : null,
      );
    }),
    card(h('h2', null, t('guide.tips')), h('ul', { class: 'steps' }, g.tips.map((x) => h('li', null, L(x))))),
    h('button', { type: 'button', class: 'btn ghost no-print', onclick: () => window.print() }, `🖨️ ${t('guide.print')}`),
  );
}

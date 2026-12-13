// Safe DOM helpers. Never use innerHTML with data: text always goes through textContent.
import { t } from './i18n.js';

/**
 * h('button', { class: 'btn', onclick: fn, 'aria-label': 'x' }, 'Text', childNode)
 * Children may be strings, numbers, nodes, arrays, null/false (skipped).
 */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'required') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

/** Replace an element's children; null/false/undefined are skipped (unlike replaceChildren). */
export function setChildren(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

/**
 * Mixed Arabic + English text: keep each English run (words, IPA, symbols) in its own
 * left-to-right island so it isn't scrambled inside an Arabic sentence.
 */
const LATIN_RUN = /([A-Za-z\/][A-Za-z0-9\u0250-\u02AF\u02C8\u02CC\u02D0\s'’.,\/\-–()+:=?!…%]*[A-Za-z0-9\u0250-\u02AF\u02D0)\/?!…%])/;
const ARABIC_RUN = /([\u0600-\u06FF](?:[\u0600-\u06FF\u064B-\u065F\s/،…]*[\u0600-\u06FF…])?)/; // a trailing … stays with its Arabic

/** English (left-to-right) text that may contain Arabic words: keep each Arabic run in its own
 * right-to-left island, so "(يشغل / يطفي)" does not break apart inside an English line. */
export function ltrMixed(text) {
  const s = String(text ?? '');
  if (!/[\u0600-\u06FF]/.test(s)) return s;
  return s.split(ARABIC_RUN).map((part, i) => (i % 2 === 1 ? h('span', { dir: 'rtl', lang: 'ar', class: part.length <= 20 ? 'rtl-run keep' : 'rtl-run' }, part) : part))
    .filter((x) => x !== '');
}

export function bidiText(text) {
  const s = String(text ?? '');
  if (!/[\u0600-\u06FF]/.test(s)) return [s];
  // split() with a capture group puts the English runs at the odd positions.
  const parts = s.split(LATIN_RUN);
  // Keep a trailing "…" and wrapping brackets with the English run, so "(I / me…)" stays one piece.
  for (let i = 1; i < parts.length; i += 2) {
    // A closing bracket whose opening bracket is outside the run belongs to the Arabic text.
    const opens = (parts[i].match(/\(/g) || []).length;
    const closes = (parts[i].match(/\)/g) || []).length;
    if (closes > opens && parts[i].endsWith(')')) { parts[i] = parts[i].slice(0, -1); parts[i + 1] = `)${parts[i + 1]}`; }
    const dots = parts[i + 1].match(/^…[?!]*/);
    if (dots) { parts[i] += dots[0]; parts[i + 1] = parts[i + 1].slice(dots[0].length); }
    // An English sentence that ends the Arabic text keeps its own full stop / ! / ? (not flipped to the left).
    const tail = parts[i + 1].match(/^([.!?]+)(\s*)$/);
    if (i === parts.length - 2 && tail) { parts[i] += tail[1]; parts[i + 1] = tail[2]; }
    // …and so does an English sentence quoted in «…»: «Please let me know.»
    if (/^\.»/.test(parts[i + 1])) { parts[i] += '.'; parts[i + 1] = parts[i + 1].slice(1); }
    if (parts[i - 1].endsWith('(') && parts[i + 1].startsWith(')')) {
      parts[i] = `(${parts[i]})`; parts[i - 1] = parts[i - 1].slice(0, -1); parts[i + 1] = parts[i + 1].slice(1);
    }
  }
  return parts.map((part, i) => (i % 2 === 1
    ? h('span', { dir: 'ltr', class: part.length <= 24 ? 'ltr-run keep' : 'ltr-run' }, part) : part))
    .filter((x) => x !== '');
}

/** Translate a string whose {placeholders} are DOM nodes (e.g. a <bdi> nickname). */
export function tNodes(key, nodes) {
  return t(key).split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const m = part.match(/^\{(\w+)\}$/);
    return m && m[1] in nodes ? nodes[m[1]] : part;
  });
}

/** Wrap user-supplied or mixed-direction text so English and Arabic don't scramble each other. */
export const bdi = (text) => h('bdi', null, text);

let toastTimer = null;
export function toast(message) {
  const box = document.getElementById('toast');
  if (!box) return;
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 3500);
}

/** Accessible confirm dialog. Resolves true/false. */
export function confirmDialog({ title, body, confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dialog', 'aria-labelledby': 'dlg-title' });
    const done = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.append(
      h('h2', { id: 'dlg-title' }, title),
      h('p', null, body),
      h('div', { class: 'row end' },
        h('button', { type: 'button', class: 'btn ghost', onclick: () => done(false) }, t('common.cancel')),
        h('button', { type: 'button', class: danger ? 'btn danger' : 'btn primary', onclick: () => done(true) }, confirmLabel),
      ),
    );
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(false); });
    document.body.appendChild(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else resolve(window.confirm(`${title}\n\n${body}`));
  });
}

/** Play-mode celebration (level up, badge, streak milestone). Resolves when closed. */
export function celebrate({ icon, title, body }) {
  return new Promise((resolve) => {
    const burst = h('div', { class: 'burst', 'aria-hidden': 'true' },
      ['🎉', '⭐', '✨', '🎈', '🌟', '🎊'].map((e, i) => h('span', { style: `--i:${i}` }, e)));
    const dlg = h('dialog', { class: 'dialog celebrate', 'aria-labelledby': 'cel-title' });
    const done = () => { dlg.close(); dlg.remove(); resolve(); };
    dlg.append(
      burst,
      h('div', { class: 'cel-icon', 'aria-hidden': 'true' }, icon),
      h('h2', { id: 'cel-title' }, title),
      body ? h('p', null, body) : null,
      h('button', { type: 'button', class: 'btn primary block', onclick: done }, t('celebrate.ok')),
    );
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(); });
    document.body.appendChild(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal(); else { toast(title); resolve(); }
  });
}

/**
 * Press-and-hold button (default 2 s) — keeps small children inside the games.
 * Works with touch, mouse and keyboard (hold Enter or Space). It is a speed bump, not a lock.
 */
export function holdButton({ label, ms = 2000, onDone }) {
  const btn = h('button', { type: 'button', class: 'btn ghost hold-btn', style: `--hold:${ms}ms` },
    h('span', { class: 'hold-fill', 'aria-hidden': 'true' }), h('span', { class: 'hold-label' }, label));
  let timer = null;
  const start = (e) => {
    if (e) e.preventDefault();
    if (timer) return;
    btn.classList.add('holding');
    timer = setTimeout(() => { timer = null; btn.classList.remove('holding'); onDone(); }, ms);
  };
  const stop = () => { clearTimeout(timer); timer = null; btn.classList.remove('holding'); };
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, stop));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start(e); });
  btn.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') stop(); });
  btn.addEventListener('click', (e) => e.preventDefault());
  return btn;
}

/** Trigger a download of a Blob without any network request. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: 'display:none' });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

export const card = (...children) => h('section', { class: 'card' }, ...children);

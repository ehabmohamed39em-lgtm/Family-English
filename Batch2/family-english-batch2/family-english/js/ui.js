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

/** Trigger a download of a Blob without any network request. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: 'display:none' });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

export const card = (...children) => h('section', { class: 'card' }, ...children);

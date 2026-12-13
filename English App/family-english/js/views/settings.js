// Per-profile settings, export, delete; and the restore-from-backup screen.
import { h, setChildren, card, toast, confirmDialog, downloadBlob, tNodes } from '../ui.js';
import { t, fmtDate, setLang } from '../i18n.js';
import { prefs } from '../prefs.js';
import { BACKUP_MAX_BYTES } from '../config.js';
import {
  AVATARS, AGE_RANGES, ARABIC_HELP, MODES, DAILY_NEW, NICK_MAX, updateProfile, deleteProfile, displayName, setActiveProfile,
} from '../profiles.js';
import { exportProfile, parseBackup, importBackup, profileExists, BackupError } from '../backup.js';

// Isolate a name inside a plain-text string (for dialogs) so RTL/LTR don't scramble.
const iso = (s) => `⁨${s}⁩`;

export function settings(ctx) {
  const p = ctx.profile;
  const name = displayName(p);
  const status = h('p', { class: 'hint', role: 'status' });
  const error = h('p', { class: 'error', role: 'alert' });

  const nickname = p.kind === 'adult'
    ? h('input', { id: 's-nick', type: 'text', maxlength: NICK_MAX, value: p.nickname, dir: 'auto', autocomplete: 'off' })
    : null;
  const avatar = h('select', { id: 's-avatar' }, AVATARS.map((a) => h('option', { value: a, selected: a === p.avatar }, a)));
  const uiLang = h('select', { id: 's-lang' },
    h('option', { value: 'ar', selected: p.uiLang === 'ar' }, t('lang.ar')),
    h('option', { value: 'en', selected: p.uiLang === 'en' }, t('lang.en')),
  );
  const age = p.kind === 'child'
    ? h('select', { id: 's-age' },
      h('option', { value: '', selected: !p.ageRange }, t('new.ageNone')),
      AGE_RANGES.map((r) => h('option', { value: r, selected: r === p.ageRange }, r)))
    : null;
  const helpGroup = h('fieldset', { class: 'radio-list' },
    h('legend', null, t('settings.arabicHelp')),
    ARABIC_HELP.map((v) => h('label', null,
      h('input', { type: 'radio', name: 'arabicHelp', value: v, checked: p.arabicHelp === v }),
      ' ', t(`arabicHelp.${v}`),
    )),
  );

  const form = h('form', { class: 'stack', novalidate: true },
    nickname ? h('div', { class: 'field' }, h('label', { for: 's-nick' }, t('new.nickname')), nickname) : null,
    h('div', { class: 'field' }, h('label', { for: 's-avatar' }, t('new.avatar')), avatar),
    h('div', { class: 'field' }, h('label', { for: 's-lang' }, t('new.uiLang')), uiLang),
    age ? h('div', { class: 'field' }, h('label', { for: 's-age' }, t('new.ageRange')), age, h('p', { class: 'hint' }, t('new.ageHint'))) : null,
    helpGroup,
    error,
    h('div', { class: 'row' }, h('button', { type: 'submit', class: 'btn primary' }, t('common.save')), status),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    try {
      const changes = {
        avatar: avatar.value,
        uiLang: uiLang.value,
        arabicHelp: form.querySelector('input[name="arabicHelp"]:checked')?.value,
      };
      if (nickname) changes.nickname = nickname.value;
      if (age) changes.ageRange = age.value || null;
      const updated = await updateProfile(p.id, changes);
      prefs.uiLang = updated.uiLang;
      setLang(updated.uiLang);
      toast(t('common.saved'));
      ctx.rerender();
    } catch (err) {
      error.textContent = err.message === 'nickname-required' ? t('err.nickname') : t('err.generic');
    }
  });

  const link = (href, label) => h('li', null, h('a', { href }, label));

  // Practice & fun: saved immediately on change. Switching mode never deletes anything.
  const funCard = p.kind === 'child' ? null : (() => {
    const modeGroup = h('fieldset', { class: 'radio-list' },
      h('legend', null, t('settings.mode')),
      MODES.map((m) => h('label', null,
        h('input', {
          type: 'radio', name: 'mode', value: m, checked: p.mode === m,
          onchange: async () => { await updateProfile(p.id, { mode: m }); toast(t('common.saved')); ctx.rerender(); },
        }),
        ' ', t(`mode.${m}`),
      )),
    );
    const dailyNew = h('select', {
      id: 's-daily',
      onchange: async (e) => { await updateProfile(p.id, { dailyNew: Number(e.target.value) }); toast(t('common.saved')); },
    }, DAILY_NEW.map((n) => h('option', { value: n, selected: n === p.dailyNew }, String(n))));
    return card(
      h('h2', null, t('settings.funTitle')),
      modeGroup,
      h('div', { class: 'field' }, h('label', { for: 's-daily' }, t('settings.dailyNew')), dailyNew),
      h('ul', { class: 'linklist' },
        p.mode === 'play' ? link('#/badges', `🏅 ${t('links.badges')}`) : null,
        link('#/rules', `📏 ${t('links.rules')}`),
      ),
    );
  })();

  return h('div', { class: 'stack' },
    h('h1', null, tNodes('settings.title', { name: h('bdi', null, name) })),
    p.kind === 'child' ? h('p', { class: 'note' }, t('settings.parentNote')) : null,
    card(h('h2', null, t('settings.profile')), form),
    funCard,
    card(
      h('h2', null, t('settings.backup')),
      h('p', null, t('settings.exportHint')),
      h('div', { class: 'row' },
        h('button', {
          type: 'button', class: 'btn primary',
          onclick: async () => {
            try {
              const { blob, filename } = await exportProfile(p.id);
              downloadBlob(blob, filename);
              toast(t('settings.exported'));
            } catch { toast(t('err.generic')); }
          },
        }, `💾 ${t('settings.export')}`),
        h('a', { class: 'btn ghost', href: '#/import' }, t('settings.restore')),
      ),
    ),
    card(
      h('h2', null, t('settings.device')),
      h('ul', { class: 'linklist' },
        link('#/who', `👥 ${t('nav.profiles')}`),
        link('#/voice', `🔊 ${t('links.voice')}`),
        link('#/guide', `🧑‍🏫 ${t('links.guide')}`),
        link('#/reports', `🚩 ${t('dict.reportsTitle')}`),
        link('#/offline', `📶 ${t('links.offline')}`),
        link('#/install', `📲 ${t('links.install')}`),
        link('#/about', `🔒 ${t('links.about')}`),
      ),
    ),
    card(
      h('h2', null, t('settings.danger')),
      h('p', null, t('settings.deleteHint')),
      h('button', {
        type: 'button', class: 'btn danger',
        onclick: async () => {
          const ok = await confirmDialog({
            title: t('confirm.delete.title', { name: iso(name) }),
            body: t('confirm.delete.body'),
            confirmLabel: t('confirm.delete.yes'),
            danger: true,
          });
          if (!ok) return;
          await deleteProfile(p.id);
          toast(t('deleted'));
          ctx.go('who');
        },
      }, `🗑️ ${p.kind === 'guest' ? t('settings.resetGuest') : t('settings.delete')}`),
    ),
  );
}

export function importView(ctx) {
  const fileInput = h('input', { id: 'imp-file', type: 'file', accept: '.json,application/json' });
  const textarea = h('textarea', { id: 'imp-text', rows: 5, dir: 'ltr', spellcheck: 'false', autocomplete: 'off' });
  const error = h('div', { class: 'error', role: 'alert' });
  const preview = h('div', { 'aria-live': 'polite' });

  const errorText = (err) => {
    if (!(err instanceof BackupError)) return t('err.generic');
    switch (err.code) {
      case 'empty': return t('err.empty');
      case 'json': return t('err.json');
      case 'format': return t('err.format');
      case 'newer': return t('err.newer');
      case 'too-big': return t('err.tooBig');
      case 'field': return t('err.field', { field: err.field });
      default: return t('err.generic');
    }
  };

  async function check() {
    error.textContent = '';
    preview.replaceChildren();
    let text = textarea.value;
    const file = fileInput.files && fileInput.files[0];
    try {
      if (file) {
        if (file.size > BACKUP_MAX_BYTES) throw new BackupError('too-big');
        text = await file.text();
      }
      const parsed = parseBackup(text);
      const exists = await profileExists(parsed.profile.id);
      const shownName = displayName(parsed.profile);
      const doImport = async (mode) => {
        try {
          const p = await importBackup(parsed, mode);
          setActiveProfile(p.id);
          prefs.uiLang = p.uiLang;
          toast(t('import.done'));
          ctx.go('home');
        } catch (err) {
          error.textContent = t('import.failed', { reason: errorText(err) });
        }
      };
      setChildren(preview, card(
        h('h2', null, t('import.preview')),
        h('p', null, h('span', { 'aria-hidden': 'true' }, `${parsed.profile.avatar} `),
          tNodes('import.summary', {
            name: h('bdi', null, shownName),
            kind: t(`kind.${parsed.profile.kind}`),
            count: String(parsed.records.length),
            date: parsed.exportedAt ? fmtDate(parsed.exportedAt) : '?',
          })),
        exists ? h('p', { class: 'note' }, t('import.exists')) : null,
        h('div', { class: 'row' },
          exists
            ? [
              h('button', { type: 'button', class: 'btn danger', onclick: () => doImport('replace') }, t('import.replace')),
              h('button', { type: 'button', class: 'btn primary', onclick: () => doImport('copy') }, t('import.copy')),
            ]
            : h('button', { type: 'button', class: 'btn primary', onclick: () => doImport('new') }, t('import.new')),
        ),
      ));
    } catch (err) {
      error.textContent = t('import.failed', { reason: errorText(err) });
    }
  }

  fileInput.addEventListener('change', () => { textarea.value = ''; });

  return h('div', { class: 'stack' },
    h('h1', null, t('import.title')),
    card(
      h('p', null, t('import.intro')),
      h('div', { class: 'field' }, h('label', { for: 'imp-file' }, t('import.open')), fileInput),
      h('div', { class: 'field' }, h('label', { for: 'imp-text' }, t('import.paste')), textarea),
      h('button', { type: 'button', class: 'btn primary', onclick: check }, t('import.check')),
      error,
    ),
    preview,
    h('p', { class: 'note' }, t('about.backups')),
  );
}

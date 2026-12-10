// Device screens: offline & storage status, install help, privacy & cost.
import { h, setChildren, card, toast } from '../ui.js';
import { t, fmtBytes } from '../i18n.js';
import { APP_VERSION, SCHEMA_VERSION } from '../config.js';
import {
  pwa, offlineStatus, storageInfo, requestPersist, promptInstall, isStandalone, checkForUpdate,
} from '../pwa.js';

export async function offline(ctx) {
  const shellBox = h('div', { 'aria-live': 'polite' });
  if (!pwa.swSupported) {
    shellBox.append(h('p', { class: 'note' }, t('offline.noSW')));
  } else {
    try {
      const s = await offlineStatus();
      const all = s.ok === s.total;
      shellBox.append(
        h('p', null, h('strong', null, t('offline.shell', { ok: s.ok, total: s.total }))),
        h('progress', { max: s.total, value: s.ok, 'aria-hidden': 'true' }),
        h('p', { class: all ? 'ok' : 'note' }, all ? `✅ ${t('offline.allReady')}` : t('offline.notReady')),
        h('p', null, t('offline.works')),
      );
    } catch {
      shellBox.append(h('p', { class: 'note' }, t('offline.notReady')));
    }
  }

  const st = await storageInfo();
  const persistBox = h('div', { class: 'stack tight' });
  const drawPersist = (persisted) => {
    setChildren(persistBox, 
      h('p', null, persisted ? `🛡️ ${t('offline.persisted')}` : t('offline.notPersisted')),
      !persisted && st.canPersist ? h('button', {
        type: 'button', class: 'btn ghost',
        onclick: async () => {
          const ok = await requestPersist();
          if (!ok) toast(t('offline.persistDenied'));
          drawPersist(ok);
        },
      }, t('offline.persistBtn')) : null,
    );
  };
  drawPersist(st.persisted);

  const updateStatus = h('p', { class: 'hint', role: 'status' });

  return h('div', { class: 'stack' },
    h('h1', null, t('offline.title')),
    card(
      h('p', { class: 'hint' }, t('offline.version', { v: APP_VERSION, s: SCHEMA_VERSION })),
      shellBox,
      pwa.registration ? h('div', { class: 'row' },
        h('button', {
          type: 'button', class: 'btn ghost',
          onclick: async () => {
            if (!navigator.onLine) { updateStatus.textContent = t('offline.needOnline'); return; }
            updateStatus.textContent = t('offline.checking');
            try {
              const found = await checkForUpdate();
              updateStatus.textContent = found ? t('update.ready') : t('offline.upToDate');
            } catch { updateStatus.textContent = t('offline.needOnline'); }
          },
        }, `🔄 ${t('offline.check')}`),
        updateStatus,
      ) : null,
    ),
    card(
      h('p', null, t('offline.storage', { used: fmtBytes(st.usage), quota: fmtBytes(st.quota) })),
      persistBox,
      h('p', { class: 'warn-text' }, `⚠️ ${t('offline.warning')}`),
      h('a', { class: 'btn ghost', href: ctx.profile ? '#/settings' : '#/import' }, `💾 ${t('settings.backup')}`),
    ),
  );
}

export function install() {
  const installed = isStandalone();
  return h('div', { class: 'stack' },
    h('h1', null, t('install.title')),
    installed
      ? card(h('p', { class: 'ok' }, t('install.already')))
      : card(
        h('p', null, t('install.intro')),
        pwa.installAvailable ? h('button', {
          type: 'button', class: 'btn primary big',
          onclick: async () => { await promptInstall(); },
        }, `📲 ${t('install.button')}`) : null,
      ),
    card(
      h('ul', { class: 'steps' },
        h('li', null, t('install.android')),
        h('li', null, t('install.ios')),
        h('li', null, t('install.desktop')),
        h('li', null, t('install.macSafari')),
        h('li', null, t('install.firefox')),
      ),
      h('p', { class: 'note' }, t('install.fallback')),
    ),
  );
}

export function about() {
  const items = ['about.free', 'about.local', 'about.public', 'about.notrack', 'about.notSecure', 'about.backups', 'about.unofficial'];
  return h('div', { class: 'stack' },
    h('h1', null, t('about.title')),
    card(h('ul', { class: 'checklist' }, items.map((k) => h('li', null, t(k))))),
    h('p', { class: 'hint' }, t('offline.version', { v: APP_VERSION, s: SCHEMA_VERSION })),
  );
}

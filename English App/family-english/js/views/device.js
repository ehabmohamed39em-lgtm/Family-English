// Device screens: offline & storage status, install help, privacy & cost.
import { h, setChildren, card, toast } from '../ui.js';
import { prefs } from '../prefs.js';
import { loadVoices, pickVoice, speak, recordingSupported, startRecording } from '../audio.js';
import { dictOfflineCard } from './library.js';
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
  const dictCard = await dictOfflineCard();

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
    dictCard,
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

export async function voice() {
  const voices = await loadVoices();
  const current = await pickVoice();
  const status = h('p', { class: 'hint', role: 'status' });
  const micStatus = h('div', { role: 'status' });

  const voiceCard = !voices.length
    ? card(h('p', { class: 'note' }, `🔇 ${t('voice.none')}`))
    : card(
      h('div', { class: 'field' },
        h('label', { for: 'v-voice' }, t('voice.choose')),
        h('select', {
          id: 'v-voice',
          onchange: (e) => { prefs.voiceURI = e.target.value; status.textContent = t('common.saved'); },
        }, voices.map((v) => h('option', { value: v.voiceURI, selected: current && v.voiceURI === current.voiceURI },
          `${v.name} (${v.lang}) — ${v.localService ? t('voice.local') : t('voice.online')}`))),
      ),
      h('div', { class: 'field' },
        h('label', { for: 'v-rate' }, t('voice.speed')),
        h('select', {
          id: 'v-rate',
          onchange: (e) => { prefs.voiceRate = e.target.value; status.textContent = t('common.saved'); },
        }, [[0.7, 'voice.slow'], [0.9, 'voice.normal'], [1.05, 'voice.fast']].map(([r, k]) =>
          h('option', { value: r, selected: Math.abs(prefs.voiceRate - r) < 0.01 }, t(k)))),
      ),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn primary', onclick: async () => {
          const ok = await speak(t('voice.testLine'));
          if (!ok) status.textContent = t('audio.noVoice');
        } }, `🔊 ${t('voice.test')}`),
        status,
      ),
    );

  return h('div', { class: 'stack' },
    h('h1', null, t('voice.title')),
    h('p', { class: 'lead' }, t('voice.intro')),
    voiceCard,
    card(
      h('h2', null, t('voice.micTitle')),
      h('p', { class: 'hint' }, t('speak.privacy')),
      recordingSupported()
        ? h('button', { type: 'button', class: 'btn ghost', onclick: async () => {
          try {
            const rec = await startRecording(3000);
            setChildren(micStatus, h('p', { class: 'hint' }, t('speak.recording')));
            const url = await new Promise((r) => setTimeout(() => r(rec.stop()), 3000));
            setChildren(micStatus, h('p', { class: 'ok' }, t('voice.micOk')), h('audio', { controls: true, src: url }));
          } catch (e) {
            const k = { denied: 'speak.denied', nomic: 'speak.nomic', unsupported: 'speak.unsupported' }[e.code] || 'speak.micError';
            setChildren(micStatus, h('p', { class: 'note' }, t(k)));
          }
        } }, `🎙️ ${t('voice.micTest')}`)
        : h('p', { class: 'note' }, t('speak.unsupported')),
      micStatus,
    ),
    h('p', { class: 'note' }, `ℹ️ ${t('voice.noRecognition')}`),
  );
}
